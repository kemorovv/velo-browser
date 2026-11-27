use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

/// Manages isolated temporary WebView2 profiles for Private Browsing
/// and optional local-only domain filter lists (no background network polling).
pub struct PrivacyManager {
    pub regular_profile_dir: PathBuf,
    pub private_profile_dir: PathBuf,
    filter_file: PathBuf,
    blocked_domains: HashSet<String>,
}

impl PrivacyManager {
    pub fn new(app_data_dir: &Path) -> Self {
        let regular_profile_dir = app_data_dir.join("profile-default");
        let private_profile_dir = app_data_dir.join(format!("profile-private-{}", Uuid::new_v4()));
        let filter_file = app_data_dir.join("local-filter-list.txt");

        let _ = fs::create_dir_all(&regular_profile_dir);

        let mut mgr = Self {
            regular_profile_dir,
            private_profile_dir,
            filter_file,
            blocked_domains: HashSet::new(),
        };
        mgr.ensure_default_filter_file();
        mgr.reload_filter_list();
        mgr
    }

    fn ensure_default_filter_file(&self) {
        if !self.filter_file.exists() {
            let initial = "# VELO Local Domain Filter List (optional, stored locally)
                           # Add one domain per line. No remote updates occur automatically.
                           doubleclick.net
                           googlesyndication.com
                           adservice.google.com
";
            let _ = fs::write(&self.filter_file, initial);
        }
    }

    pub fn reload_filter_list(&mut self) {
        self.blocked_domains.clear();
        if let Ok(content) = fs::read_to_string(&self.filter_file) {
            for line in content.lines() {
                let trimmed = line.trim().to_lowercase();
                if !trimmed.is_empty() && !trimmed.starts_with('#') {
                    self.blocked_domains.insert(trimmed);
                }
            }
        }
    }

    pub fn is_host_blocked(&self, host: &str) -> bool {
        let lower = host.to_lowercase();
        self.blocked_domains
            .iter()
            .any(|domain| lower == *domain || lower.ends_with(&format!(".{domain}")))
    }

    pub fn filter_rules_count(&self) -> usize {
        self.blocked_domains.len()
    }

    pub fn ensure_private_profile_dir(&self) -> PathBuf {
        let _ = fs::create_dir_all(&self.private_profile_dir);
        self.private_profile_dir.clone()
    }

    /// Removes temporary private browsing data directory on exit.
    pub fn cleanup_private_profile(&self) {
        if self.private_profile_dir.exists() {
            let _ = fs::remove_dir_all(&self.private_profile_dir);
        }
    }
}
