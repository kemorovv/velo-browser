//! Omnibox suggestions sourced entirely from local data: bookmarks, history,
//! quick-access shortcuts, plus a synthetic "search for" row.
//!
//! Ranking is deliberately simple and predictable: an exact host/prefix hit wins,
//! then title-prefix, then substring; ties break on visit count and recency. All
//! queries are served from indexes added in migration 002, and the whole thing is
//! one round-trip per keystroke (debounced by the UI).

use crate::database::DbError;
use crate::navigation::SearchEngine;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};

/// Maximum number of suggestions the backend will ever return.
pub const MAX_SUGGESTIONS: usize = 10;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Suggestion {
    /// "bookmark" | "history" | "quick_access" | "search"
    pub kind: String,
    pub title: String,
    pub url: String,
    pub host: String,
    pub visit_count: i64,
}

/// Extracts a display host (without scheme/path) for a stored URL.
fn host_of(raw: &str) -> String {
    match url::Url::parse(raw) {
        Ok(u) => u
            .host_str()
            .map(|h| h.trim_start_matches("www.").to_string())
            .unwrap_or_else(|| raw.to_string()),
        Err(_) => raw
            .trim_start_matches("https://")
            .trim_start_matches("http://")
            .split('/')
            .next()
            .unwrap_or(raw)
            .to_string(),
    }
}

/// True when the input looks like something the user intends as a URL rather than
/// a search phrase — then we suppress the "search for ..." row because pressing
/// Enter would already navigate.
fn looks_like_url(input: &str) -> bool {
    let t = input.trim();
    if t.is_empty() || t.contains(char::is_whitespace) {
        return false;
    }
    t.starts_with("http://")
        || t.starts_with("https://")
        || t.starts_with("localhost")
        || t.starts_with("127.0.0.1")
        || (t.contains('.') && !t.starts_with('.') && !t.ends_with('.'))
}

fn push_unique(out: &mut Vec<Suggestion>, seen: &mut std::collections::HashSet<String>, s: Suggestion) {
    if seen.insert(s.url.clone()) {
        out.push(s);
    }
}

/// Collects bookmark matches. Prefix matches on title or host rank first.
fn bookmark_matches(conn: &Connection, pattern_prefix: &str, pattern_any: &str) -> rusqlite::Result<Vec<Suggestion>> {
    let mut stmt = conn.prepare(
        "SELECT title, url FROM bookmarks
         WHERE title LIKE ?1 ESCAPE '\\' OR url LIKE ?2 ESCAPE '\\'
         ORDER BY
            CASE
                WHEN url LIKE ?1 ESCAPE '\\' THEN 0
                WHEN title LIKE ?1 ESCAPE '\\' THEN 1
                ELSE 2
            END,
            title COLLATE NOCASE
         LIMIT 6;",
    )?;
    let rows = stmt.query_map([pattern_prefix, pattern_any], |row| {
        let title: String = row.get(0)?;
        let url: String = row.get(1)?;
        Ok((title, url))
    })?;

    let mut out = Vec::new();
    for r in rows {
        let (title, url) = r?;
        out.push(Suggestion {
            kind: "bookmark".to_string(),
            host: host_of(&url),
            title: if title.trim().is_empty() { host_of(&url) } else { title },
            url,
            visit_count: 0,
        });
    }
    Ok(out)
}

/// Collects history matches, aggregated per URL so a frequently visited page
/// surfaces once with its total visit count.
fn history_matches(conn: &Connection, pattern_prefix: &str, pattern_any: &str) -> rusqlite::Result<Vec<Suggestion>> {
    let mut stmt = conn.prepare(
        "SELECT title, url, SUM(visit_count) AS visits, MAX(visited_at) AS last_visit
         FROM history
         WHERE title LIKE ?1 ESCAPE '\\' OR url LIKE ?2 ESCAPE '\\'
         GROUP BY url
         ORDER BY
            CASE
                WHEN url LIKE ?1 ESCAPE '\\' THEN 0
                WHEN title LIKE ?1 ESCAPE '\\' THEN 1
                ELSE 2
            END,
            visits DESC,
            last_visit DESC
         LIMIT 8;",
    )?;
    let rows = stmt.query_map([pattern_prefix, pattern_any], |row| {
        let title: String = row.get(0)?;
        let url: String = row.get(1)?;
        let visits: i64 = row.get(2).unwrap_or(0);
        Ok((title, url, visits))
    })?;

    let mut out = Vec::new();
    for r in rows {
        let (title, url, visits) = r?;
        out.push(Suggestion {
            kind: "history".to_string(),
            host: host_of(&url),
            title: if title.trim().is_empty() || title == url {
                host_of(&url)
            } else {
                title
            },
            url,
            visit_count: visits,
        });
    }
    Ok(out)
}

fn quick_access_matches(conn: &Connection, pattern_prefix: &str, pattern_any: &str) -> rusqlite::Result<Vec<Suggestion>> {
    let mut stmt = conn.prepare(
        "SELECT title, url FROM quick_access
         WHERE title LIKE ?1 ESCAPE '\\' OR url LIKE ?2 ESCAPE '\\'
         ORDER BY sort_order ASC
         LIMIT 4;",
    )?;
    let rows = stmt.query_map([pattern_prefix, pattern_any], |row| {
        let title: String = row.get(0)?;
        let url: String = row.get(1)?;
        Ok((title, url))
    })?;

    let mut out = Vec::new();
    for r in rows {
        let (title, url) = r?;
        out.push(Suggestion {
            kind: "quick_access".to_string(),
            host: host_of(&url),
            title,
            url,
            visit_count: 0,
        });
    }
    Ok(out)
}

/// Escapes `%`, `_` and `\` so user input cannot inject LIKE wildcards.
fn escape_like(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 4);
    for ch in input.chars() {
        match ch {
            '\\' | '%' | '_' => {
                out.push('\\');
                out.push(ch);
            }
            _ => out.push(ch),
        }
    }
    out
}

/// Builds the suggestion list for a raw address-bar query.
pub fn suggest(
    db: &crate::database::Database,
    query: &str,
    engine: &SearchEngine,
    limit: usize,
) -> Result<Vec<Suggestion>, DbError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let limit = limit.clamp(1, MAX_SUGGESTIONS);
    let escaped = escape_like(trimmed);
    let prefix_pattern = format!("{escaped}%");
    let any_pattern = format!("%{escaped}%");

    let collected = db.with_conn(|conn| {
        let mut merged = Vec::new();
        let mut seen = std::collections::HashSet::new();

        // Quick access (curated by the user) and bookmarks (explicit saves) outrank
        // passive history, but within each group prefix matches already sort first.
        for s in quick_access_matches(conn, &prefix_pattern, &any_pattern)? {
            push_unique(&mut merged, &mut seen, s);
        }
        for s in bookmark_matches(conn, &prefix_pattern, &any_pattern)? {
            push_unique(&mut merged, &mut seen, s);
        }
        for s in history_matches(conn, &prefix_pattern, &any_pattern)? {
            push_unique(&mut merged, &mut seen, s);
        }
        Ok(merged)
    })?;

    let mut out: Vec<Suggestion> = collected.into_iter().take(limit.saturating_sub(1).max(0)).collect();

    if !looks_like_url(trimmed) {
        out.push(Suggestion {
            kind: "search".to_string(),
            title: format!("Искать «{trimmed}»"),
            url: engine.search_url(trimmed),
            host: String::new(),
            visit_count: 0,
        });
    } else if out.is_empty() {
        // Nothing local matched a URL-looking input: offer to open it directly.
        let host = host_of(trimmed);
        out.push(Suggestion {
            kind: "search".to_string(),
            title: format!("Открыть {host}"),
            url: format!("https://{trimmed}"),
            host,
            visit_count: 0,
        });
    }

    out.truncate(limit);
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::Database;
    use std::path::PathBuf;

    fn temp_db(tag: &str) -> (Database, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "velo-sugg-test-{tag}-{}-{}",
            std::process::id(),
            chrono::Utc::now().timestamp_millis()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        let db = Database::init(&dir).expect("db init");
        (db, dir)
    }

    fn seed_history(db: &Database, url: &str, title: &str) {
        db.with_conn(|conn| {
            conn.execute(
                "INSERT INTO history (url, title, visit_count) VALUES (?1, ?2, 3);",
                rusqlite::params![url, title],
            )
        })
        .expect("seed history");
    }

    fn seed_bookmark(db: &Database, url: &str, title: &str) {
        db.with_conn(|conn| {
            conn.execute(
                "INSERT INTO bookmarks (id, folder_id, title, url) VALUES (?1, 'bar', ?2, ?3);",
                rusqlite::params![uuid::Uuid::new_v4().to_string(), title, url],
            )
        })
        .expect("seed bookmark");
    }

    #[test]
    fn extracts_host_without_www() {
        assert_eq!(host_of("https://www.rust-lang.org/learn"), "rust-lang.org");
        assert_eq!(host_of("github.com"), "github.com");
    }

    #[test]
    fn detects_url_like_input() {
        assert!(looks_like_url("example.com"));
        assert!(looks_like_url("https://a.test/x"));
        assert!(looks_like_url("localhost:3000"));
        assert!(!looks_like_url("how to write rust"));
        assert!(!looks_like_url(""));
    }

    #[test]
    fn escapes_like_wildcards() {
        assert_eq!(escape_like("100%_ok"), "100\\%\\_ok");
    }

    #[test]
    fn returns_local_matches_and_search_row() {
        let (db, dir) = temp_db("basic");
        seed_bookmark(&db, "https://github.com/kemorovv/velo-browser", "VELO Browser");
        seed_history(&db, "https://github.com/trending", "GitHub Trending");

        let res = suggest(&db, "git", &SearchEngine::Google, 8).expect("suggest");
        assert!(!res.is_empty());
        assert!(
            res.iter().any(|s| s.url.contains("github.com")),
            "expected a GitHub hit, got {res:?}"
        );
        // The last row is always the synthetic search entry for non-URL queries.
        let last = res.last().unwrap();
        assert_eq!(last.kind, "search");

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn deduplicates_history_by_url() {
        let (db, dir) = temp_db("dedup");
        for _ in 0..3 {
            seed_history(&db, "https://example.com/page", "Example Page");
        }

        let res = suggest(&db, "example", &SearchEngine::Google, 8).expect("suggest");
        let hits: Vec<_> = res.iter().filter(|s| s.url == "https://example.com/page").collect();
        assert_eq!(hits.len(), 1, "history must be aggregated per URL");

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn respects_limit() {
        let (db, dir) = temp_db("limit");
        for i in 0..20 {
            seed_history(&db, &format!("https://site{i}.test/"), &format!("Site {i}"));
        }
        let res = suggest(&db, "site", &SearchEngine::Google, 5).expect("suggest");
        assert!(res.len() <= 5, "got {} suggestions", res.len());

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn empty_query_yields_nothing() {
        let (db, dir) = temp_db("empty");
        assert!(suggest(&db, "   ", &SearchEngine::Google, 8).unwrap().is_empty());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn url_like_input_offers_open_not_search() {
        let (db, dir) = temp_db("urlopen");
        let res = suggest(&db, "newsite.test", &SearchEngine::Google, 8).expect("suggest");
        assert_eq!(res.len(), 1);
        assert_eq!(res[0].kind, "search");
        assert!(res[0].url.starts_with("https://newsite.test"));
        assert!(res[0].title.starts_with("Открыть"));

        let _ = std::fs::remove_dir_all(dir);
    }
}
