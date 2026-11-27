use crate::database::{Database, DbError};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkFolder {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub sort_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bookmark {
    pub id: String,
    pub folder_id: String,
    pub title: String,
    pub url: String,
    pub favicon: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BookmarkTree {
    pub folders: Vec<BookmarkFolder>,
    pub bookmarks: Vec<Bookmark>,
}

pub fn list_all(db: &Database) -> Result<BookmarkTree, DbError> {
    db.with_conn(|conn| {
        let mut f_stmt = conn.prepare(
            "SELECT id, name, parent_id, sort_order FROM bookmark_folders ORDER BY sort_order ASC, name ASC;",
        )?;
        let folders = f_stmt
            .query_map([], |row| {
                Ok(BookmarkFolder {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    parent_id: row.get(2)?,
                    sort_order: row.get(3)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();

        let mut b_stmt = conn.prepare(
            "SELECT id, folder_id, title, url, favicon, sort_order, created_at
             FROM bookmarks ORDER BY sort_order ASC, created_at DESC;",
        )?;
        let bookmarks = b_stmt
            .query_map([], |row| {
                Ok(Bookmark {
                    id: row.get(0)?,
                    folder_id: row.get(1)?,
                    title: row.get(2)?,
                    url: row.get(3)?,
                    favicon: row.get(4)?,
                    sort_order: row.get(5)?,
                    created_at: row.get(6)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();

        Ok(BookmarkTree { folders, bookmarks })
    })
}

pub fn add_bookmark(
    db: &Database,
    folder_id: &str,
    title: &str,
    url: &str,
    favicon: Option<&str>,
) -> Result<Bookmark, DbError> {
    let id = Uuid::new_v4().to_string();
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO bookmarks (id, folder_id, title, url, favicon) VALUES (?1, ?2, ?3, ?4, ?5);",
            rusqlite::params![id, folder_id, title, url, favicon],
        )?;
        conn.query_row(
            "SELECT id, folder_id, title, url, favicon, sort_order, created_at FROM bookmarks WHERE id = ?1;",
            [&id],
            |row| {
                Ok(Bookmark {
                    id: row.get(0)?,
                    folder_id: row.get(1)?,
                    title: row.get(2)?,
                    url: row.get(3)?,
                    favicon: row.get(4)?,
                    sort_order: row.get(5)?,
                    created_at: row.get(6)?,
                })
            },
        )
    })
}

pub fn update_bookmark(
    db: &Database,
    id: &str,
    title: &str,
    url: &str,
    folder_id: &str,
) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute(
            "UPDATE bookmarks SET title = ?1, url = ?2, folder_id = ?3, updated_at = datetime('now') WHERE id = ?4;",
            rusqlite::params![title, url, folder_id, id],
        )?;
        Ok(())
    })
}

pub fn delete_bookmark(db: &Database, id: &str) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute("DELETE FROM bookmarks WHERE id = ?1;", [id])?;
        Ok(())
    })
}

pub fn create_folder(
    db: &Database,
    name: &str,
    parent_id: Option<&str>,
) -> Result<BookmarkFolder, DbError> {
    let id = Uuid::new_v4().to_string();
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO bookmark_folders (id, name, parent_id) VALUES (?1, ?2, ?3);",
            rusqlite::params![id, name, parent_id],
        )?;
        Ok(BookmarkFolder {
            id,
            name: name.to_string(),
            parent_id: parent_id.map(ToString::to_string),
            sort_order: 0,
        })
    })
}

pub fn rename_folder(db: &Database, id: &str, name: &str) -> Result<(), DbError> {
    db.with_conn(|conn| {
        conn.execute(
            "UPDATE bookmark_folders SET name = ?1 WHERE id = ?2;",
            rusqlite::params![name, id],
        )?;
        Ok(())
    })
}

pub fn delete_folder(db: &Database, id: &str) -> Result<(), DbError> {
    if id == "bar" || id == "other" {
        return Ok(());
    }
    db.with_conn(|conn| {
        conn.execute("DELETE FROM bookmark_folders WHERE id = ?1;", [id])?;
        Ok(())
    })
}

pub fn search_bookmarks(db: &Database, query: &str) -> Result<Vec<Bookmark>, DbError> {
    let pattern = format!("%{}%", query.trim());
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, folder_id, title, url, favicon, sort_order, created_at
             FROM bookmarks
             WHERE title LIKE ?1 OR url LIKE ?1
             ORDER BY created_at DESC LIMIT 200;",
        )?;
        let rows = stmt.query_map([pattern], |row| {
            Ok(Bookmark {
                id: row.get(0)?,
                folder_id: row.get(1)?,
                title: row.get(2)?,
                url: row.get(3)?,
                favicon: row.get(4)?,
                sort_order: row.get(5)?,
                created_at: row.get(6)?,
            })
        })?;
        Ok(rows.filter_map(Result::ok).collect())
    })
}

/// Exports all bookmarks to standard Netscape Bookmark HTML format.
pub fn export_html(db: &Database) -> Result<String, DbError> {
    let tree = list_all(db)?;
    let mut out = String::from(
        "<!DOCTYPE NETSCAPE-Bookmark-file-1>\n\
         <META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n\
         <TITLE>Закладки VELO</TITLE>\n\
         <H1>Закладки VELO</H1>\n\
         <DL><p>\n",
    );

    for folder in &tree.folders {
        out.push_str(&format!(
            "  <DT><H3>{}</H3>\n  <DL><p>\n",
            escape_html(&folder.name)
        ));
        for bm in tree.bookmarks.iter().filter(|b| b.folder_id == folder.id) {
            out.push_str(&format!(
                "    <DT><A HREF=\"{}\">{}</A>\n",
                escape_html(&bm.url),
                escape_html(&bm.title)
            ));
        }
        out.push_str("  </DL><p>\n");
    }
    out.push_str("</DL><p>\n");
    Ok(out)
}

/// Imports bookmarks from a Netscape HTML bookmarks export into the target folder.
pub fn import_html(db: &Database, html: &str, target_folder_id: &str) -> Result<usize, DbError> {
    let mut imported = 0usize;
    let lower = html.to_lowercase();
    let mut cursor = 0usize;

    db.with_tx(|tx| {
        while let Some(a_pos) = lower[cursor..].find("<a ") {
            let start = cursor + a_pos;
            let Some(href_rel) = lower[start..].find("href=\"") else {
                break;
            };
            let href_start = start + href_rel + 6;
            let Some(href_end_rel) = html[href_start..].find('"') else {
                break;
            };
            let url = &html[href_start..href_start + href_end_rel];

            let Some(tag_close_rel) = html[href_start + href_end_rel..].find('>') else {
                break;
            };
            let title_start = href_start + href_end_rel + tag_close_rel + 1;
            let Some(a_close_rel) = lower[title_start..].find("</a>") else {
                break;
            };
            let title = html[title_start..title_start + a_close_rel].trim();

            if url.starts_with("http://") || url.starts_with("https://") {
                let id = Uuid::new_v4().to_string();
                let clean_title = if title.is_empty() { url } else { title };
                tx.execute(
                    "INSERT INTO bookmarks (id, folder_id, title, url) VALUES (?1, ?2, ?3, ?4);",
                    rusqlite::params![id, target_folder_id, clean_title, url],
                )?;
                imported += 1;
            }
            cursor = title_start + a_close_rel + 4;
        }
        Ok(())
    })?;

    Ok(imported)
}

fn escape_html(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
