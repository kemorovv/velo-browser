use serde::{Deserialize, Serialize};
use url::Url;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SearchEngine {
    Google,
    Bing,
    DuckDuckGo,
    Startpage,
}

impl SearchEngine {
    pub fn from_str_or_default(value: &str) -> Self {
        match value.to_lowercase().as_str() {
            "bing" => Self::Bing,
            "duckduckgo" => Self::DuckDuckGo,
            "startpage" => Self::Startpage,
            _ => Self::Google,
        }
    }

    pub fn search_url(&self, query: &str) -> String {
        let encoded: String = url::form_urlencoded::byte_serialize(query.as_bytes()).collect();
        match self {
            Self::Google => format!("https://www.google.com/search?q={encoded}"),
            Self::Bing => format!("https://www.bing.com/search?q={encoded}"),
            Self::DuckDuckGo => format!("https://duckduckgo.com/?q={encoded}"),
            Self::Startpage => format!("https://www.startpage.com/sp/search?query={encoded}"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum ResolvedTarget {
    Internal { page: String },
    External { url: String },
}

pub fn is_internal_url(raw: &str) -> bool {
    raw.trim().starts_with("velo://")
}

/// Validates and resolves user address-bar input into either an internal VELO page,
/// a direct HTTPS/HTTP URL, or a search query URL for the configured search engine.
pub fn resolve_address_input(input: &str, engine: &SearchEngine) -> Result<ResolvedTarget, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Ok(ResolvedTarget::Internal {
            page: "velo://newtab".to_string(),
        });
    }

    if trimmed.starts_with("velo://") {
        let normalized = trimmed.to_lowercase();
        return match normalized.as_str() {
            "velo://newtab"
            | "velo://settings"
            | "velo://bookmarks"
            | "velo://history"
            | "velo://downloads"
            | "velo://passwords"
            | "velo://error" => Ok(ResolvedTarget::Internal { page: normalized }),
            _ => Err("Неизвестная внутренняя страница VELO.".to_string()),
        };
    }

    // Block unsafe schemes from direct address bar navigation
    let lower = trimmed.to_lowercase();
    if lower.starts_with("javascript:")
        || lower.starts_with("vbscript:")
        || lower.starts_with("data:")
    {
        return Err("Переход по данной схеме URL заблокирован политикой безопасности VELO.".to_string());
    }

    // If explicit http/https URL
    if lower.starts_with("https://") || lower.starts_with("http://") {
        let parsed = Url::parse(trimmed)
            .map_err(|_| "Некорректный формат URL. Проверьте адрес и повторите попытку.".to_string())?;
        return Ok(ResolvedTarget::External {
            url: parsed.to_string(),
        });
    }

    // Check localhost or domain-like input (no whitespace and contains dot or localhost)
    let looks_like_host = !trimmed.contains(char::is_whitespace)
        && (trimmed.starts_with("localhost")
            || trimmed.starts_with("127.0.0.1")
            || (trimmed.contains('.') && !trimmed.starts_with('.') && !trimmed.ends_with('.')));

    if looks_like_host {
        let scheme = if trimmed.starts_with("localhost") || trimmed.starts_with("127.0.0.1") {
            "http"
        } else {
            "https"
        };
        let candidate = format!("{scheme}://{trimmed}");
        if let Ok(parsed) = Url::parse(&candidate) {
            return Ok(ResolvedTarget::External {
                url: parsed.to_string(),
            });
        }
    }

    // Otherwise treat as a search query
    Ok(ResolvedTarget::External {
        url: engine.search_url(trimmed),
    })
}

/// Validates navigation URLs triggered inside a child webview.
pub fn is_navigation_allowed(url: &Url) -> bool {
    matches!(url.scheme(), "https" | "http" | "about" | "blob")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_domain_with_https() {
        let res = resolve_address_input("example.com", &SearchEngine::Google).unwrap();
        match res {
            ResolvedTarget::External { url } => assert_eq!(url, "https://example.com/"),
            _ => panic!("expected external"),
        }
    }

    #[test]
    fn resolves_search_query() {
        let res = resolve_address_input("rust tauri browser", &SearchEngine::DuckDuckGo).unwrap();
        match res {
            ResolvedTarget::External { url } => {
                assert!(url.starts_with("https://duckduckgo.com/?q="));
            }
            _ => panic!("expected search url"),
        }
    }

    #[test]
    fn blocks_javascript_scheme() {
        let res = resolve_address_input("javascript:alert(1)", &SearchEngine::Google);
        assert!(res.is_err());
    }
}
