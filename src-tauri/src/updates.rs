use serde::{Deserialize, Serialize};
use std::process::Command;
use thiserror::Error;

const REPO_API: &str = "https://api.github.com/repos/kemorovv/velo-browser/releases/latest";
const REPO_OWNER: &str = "kemorovv";
const REPO_NAME: &str = "velo-browser";

#[derive(Debug, Error)]
pub enum UpdateError {
    #[error("Не удалось проверить обновления: {0}")]
    Network(String),
    #[error("GitHub вернул некорректные данные релиза.")]
    InvalidResponse,
    #[error("Для этой платформы нет установщика VELO.")]
    NoInstaller,
    #[error("Нельзя установить версию старше или равную текущей.")]
    NotNewer,
    #[error("Не удалось скачать установщик: {0}")]
    Download(String),
    #[error("Не удалось запустить установщик: {0}")]
    Launch(String),
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub installer_size: u64,
    pub published_at: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    html_url: String,
    published_at: Option<String>,
    assets: Vec<GithubAsset>,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

fn parse_version(raw: &str) -> Option<(u64, u64, u64)> {
    let value = raw.trim().trim_start_matches('v');
    let core = value.split('-').next()?;
    let mut parts = core.split('.');
    Some((
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
        parts.next()?.parse().ok()?,
    ))
}

fn is_newer(current: &str, latest: &str) -> bool {
    parse_version(latest).unwrap_or((0, 0, 0)) > parse_version(current).unwrap_or((0, 0, 0))
}

fn installer_asset(release: &GithubRelease) -> Option<&GithubAsset> {
    release.assets.iter().find(|asset| asset.name == "VELO_Setup.exe")
}

pub async fn check() -> Result<UpdateInfo, UpdateError> {
    let client = reqwest::Client::builder()
        .user_agent(format!("VELO Browser/{}", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| UpdateError::Network(e.to_string()))?;
    let release: GithubRelease = client
        .get(REPO_API)
        .send()
        .await
        .map_err(|e| UpdateError::Network(e.to_string()))?
        .error_for_status()
        .map_err(|e| UpdateError::Network(e.to_string()))?
        .json()
        .await
        .map_err(|e| UpdateError::InvalidResponse)?;
    let asset = installer_asset(&release).ok_or(UpdateError::NoInstaller)?;
    let latest = release.tag_name.trim_start_matches('v').to_string();
    let current = env!("CARGO_PKG_VERSION").to_string();
    let release_url = release.html_url.clone();
    Ok(UpdateInfo {
        current_version: current.clone(),
        latest_version: latest.clone(),
        update_available: is_newer(&current, &latest),
        release_url,
        installer_size: asset.size,
        published_at: release.published_at,
    })
}

pub async fn download_and_launch() -> Result<UpdateInfo, UpdateError> {
    let client = reqwest::Client::builder()
        .user_agent(format!("VELO Browser/{}", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| UpdateError::Network(e.to_string()))?;
    let release: GithubRelease = client
        .get(REPO_API)
        .send()
        .await
        .map_err(|e| UpdateError::Network(e.to_string()))?
        .error_for_status()
        .map_err(|e| UpdateError::Network(e.to_string()))?
        .json()
        .await
        .map_err(|_| UpdateError::InvalidResponse)?;
    let asset = installer_asset(&release).ok_or(UpdateError::NoInstaller)?;
    let latest = release.tag_name.trim_start_matches('v').to_string();
    let current = env!("CARGO_PKG_VERSION").to_string();
    let release_url = release.html_url.clone();
    if !is_newer(&current, &latest) {
        return Err(UpdateError::NotNewer);
    }
    if !asset.browser_download_url.starts_with("https://github.com/")
        || !asset.browser_download_url.contains(&format!("/{REPO_OWNER}/{REPO_NAME}/"))
    {
        return Err(UpdateError::InvalidResponse);
    }

    let bytes = client
        .get(&asset.browser_download_url)
        .send()
        .await
        .map_err(|e| UpdateError::Download(e.to_string()))?
        .error_for_status()
        .map_err(|e| UpdateError::Download(e.to_string()))?
        .bytes()
        .await
        .map_err(|e| UpdateError::Download(e.to_string()))?;
    let mut path = std::env::temp_dir();
    path.push(format!("VELO_Setup-{latest}.exe"));
    tokio::fs::write(&path, &bytes)
        .await
        .map_err(|e| UpdateError::Download(e.to_string()))?;

    #[cfg(target_os = "windows")]
    {
        Command::new(&path)
            .spawn()
            .map_err(|e| UpdateError::Launch(e.to_string()))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
        return Err(UpdateError::Launch("Установка поддерживается только в Windows-сборке.".to_string()));
    }

    Ok(UpdateInfo {
        current_version: current,
        latest_version: latest,
        update_available: true,
        release_url,
        installer_size: asset.size,
        published_at: release.published_at,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_without_v_prefix() {
        assert!(is_newer("1.2.0", "v1.3.0"));
        assert!(!is_newer("1.3.0", "1.3.0"));
        assert!(!is_newer("1.4.0", "1.3.9"));
    }

    #[test]
    fn selects_only_named_installer() {
        let release = GithubRelease {
            tag_name: "v1.3.0".to_string(),
            html_url: "https://github.com/kemorovv/velo-browser/releases/tag/v1.3.0".to_string(),
            published_at: None,
            assets: vec![
                GithubAsset { name: "notes.txt".to_string(), browser_download_url: String::new(), size: 1 },
                GithubAsset { name: "VELO_Setup.exe".to_string(), browser_download_url: String::new(), size: 2 },
            ],
        };
        assert_eq!(installer_asset(&release).unwrap().size, 2);
    }
}
