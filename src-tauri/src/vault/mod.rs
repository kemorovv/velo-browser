//! Local password vault backed by Argon2id + AES-256-GCM.
//!
//! Threat model: the SQLite file is at rest on the user's disk. Anyone who can
//! read it (backup, sync folder, other local account) must not learn the stored
//! website passwords. We therefore derive a 32-byte key from the user's master
//! password with Argon2id and encrypt every password with AES-256-GCM using a
//! fresh random nonce per record. The derived key is held only in memory and is
//! zeroized on lock and on process exit.
//!
//! What this does *not* protect against: malware running as the same user while
//! the vault is unlocked, or a keylogger capturing the master password. That is
//! the same boundary every desktop password manager has.

use crate::database::{Database, DbError};
use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use rand::rngs::OsRng;
use rand::RngCore;
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use zeroize::Zeroize;

/// Argon2id cost parameters. 64 MiB / 3 passes is a reasonable desktop default:
/// roughly 100-200 ms on a modern CPU, far above GPU-cracking territory.
const KDF_M_COST: u32 = 64 * 1024;
const KDF_T_COST: u32 = 3;
const KDF_P_COST: u32 = 1;
const KEY_LEN: usize = 32;
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;

/// Marker plaintext encrypted with the derived key at creation time. Successfully
/// decrypting it proves the supplied master password is correct.
const VERIFIER_PLAINTEXT: &[u8] = b"velo-vault-verifier-v1";

#[derive(Debug, Error)]
pub enum VaultError {
    #[error("Хранилище паролей не создано.")]
    NotInitialized,
    #[error("Хранилище паролей заблокировано. Введите мастер-пароль.")]
    Locked,
    #[error("Хранилище уже создано.")]
    AlreadyInitialized,
    #[error("Неверный мастер-пароль.")]
    WrongMasterPassword,
    #[error("Мастер-пароль должен содержать не менее 8 символов.")]
    MasterPasswordTooShort,
    #[error("Слишком много попыток. Подождите {0} с.")]
    Throttled(u64),
    #[error("Запись пароля не принадлежит текущему сайту.")]
    OriginMismatch,
    #[error("Ошибка шифрования данных.")]
    Crypto,
    #[error("Ошибка базы данных: {0}")]
    Db(#[from] DbError),
}

impl From<VaultError> for String {
    fn from(e: VaultError) -> Self {
        e.to_string()
    }
}

/// A credential as exposed to the UI. The password is only present when the
/// caller explicitly asked for it (reveal / autofill), never in listings.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialSummary {
    pub id: String,
    pub origin: String,
    pub username: String,
    pub created_at: String,
    pub updated_at: String,
    pub last_used_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub initialized: bool,
    pub unlocked: bool,
    pub credential_count: i64,
    pub kdf_m_cost: u32,
    pub kdf_t_cost: u32,
    pub kdf_p_cost: u32,
}

/// In-memory vault state. `key` is `None` while locked.
pub struct VaultState {
    key: Option<[u8; KEY_LEN]>,
    /// Consecutive failed unlock attempts, used for escalating throttling.
    failed_attempts: u32,
    /// Instant before which another unlock attempt is refused.
    retry_after: Option<std::time::Instant>,
}

impl Default for VaultState {
    fn default() -> Self {
        Self {
            key: None,
            failed_attempts: 0,
            retry_after: None,
        }
    }
}

impl VaultState {
    pub fn is_unlocked(&self) -> bool {
        self.key.is_some()
    }

    pub fn lock(&mut self) {
        if let Some(mut key) = self.key.take() {
            key.zeroize();
        }
    }

    fn key_bytes(&self) -> Result<[u8; KEY_LEN], VaultError> {
        self.key.ok_or(VaultError::Locked)
    }
}

impl Drop for VaultState {
    fn drop(&mut self) {
        self.lock();
    }
}

/// Normalises a URL or bare host into the `scheme://host[:port]` form used as the
/// credential key. Anything unparseable is lowercased and returned as-is.
pub fn normalize_origin(input: &str) -> String {
    let trimmed = input.trim();
    if let Ok(parsed) = url::Url::parse(trimmed) {
        if let Some(host) = parsed.host_str() {
            let scheme = match parsed.scheme() {
                "http" | "https" => parsed.scheme(),
                _ => "https",
            };
            // Deliberately drop the path: a credential is scoped to a site.
            return match parsed.port() {
                Some(port) => format!("{scheme}://{host}:{port}"),
                None => format!("{scheme}://{host}"),
            };
        }
    }
    trimmed.to_lowercase()
}

fn derive_key(
    master: &str,
    salt: &[u8],
    m_cost: u32,
    t_cost: u32,
    p_cost: u32,
) -> Result<[u8; KEY_LEN], VaultError> {
    let params = Params::new(m_cost, t_cost, p_cost, Some(KEY_LEN)).map_err(|_| VaultError::Crypto)?;
    let argon = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut out = [0u8; KEY_LEN];
    argon
        .hash_password_into(master.as_bytes(), salt, &mut out)
        .map_err(|_| VaultError::Crypto)?;
    Ok(out)
}

fn encrypt(key: &[u8; KEY_LEN], plaintext: &[u8]) -> Result<(Vec<u8>, [u8; NONCE_LEN]), VaultError> {
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ct = cipher
        .encrypt(nonce, plaintext)
        .map_err(|_| VaultError::Crypto)?;
    Ok((ct, nonce_bytes))
}

fn decrypt(key: &[u8; KEY_LEN], ct: &[u8], nonce_bytes: &[u8]) -> Result<Vec<u8>, VaultError> {
    if nonce_bytes.len() != NONCE_LEN {
        return Err(VaultError::Crypto);
    }
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    let nonce = Nonce::from_slice(nonce_bytes);
    cipher.decrypt(nonce, ct).map_err(|_| VaultError::Crypto)
}

struct VaultRow {
    salt: Vec<u8>,
    m_cost: u32,
    t_cost: u32,
    p_cost: u32,
    verifier: Vec<u8>,
    verifier_nonce: Vec<u8>,
}

fn load_vault_row(db: &Database) -> Result<Option<VaultRow>, VaultError> {
    let row = db.with_conn(|conn| {
        conn.query_row(
            "SELECT kdf_salt, kdf_m_cost, kdf_t_cost, kdf_p_cost, verifier, verifier_nonce
             FROM credential_vault WHERE id = 1;",
            [],
            |row| {
                Ok(VaultRow {
                    salt: row.get(0)?,
                    m_cost: row.get::<_, i64>(1)? as u32,
                    t_cost: row.get::<_, i64>(2)? as u32,
                    p_cost: row.get::<_, i64>(3)? as u32,
                    verifier: row.get(4)?,
                    verifier_nonce: row.get(5)?,
                })
            },
        )
        .optional()
    })
    .map_err(|e| e)?;
    Ok(row)
}

/// Returns the vault status without requiring the vault to be unlocked.
pub fn status(db: &Database, state: &VaultState) -> Result<VaultStatus, VaultError> {
    let row = load_vault_row(db)?;
    let count = db
        .with_conn(|conn| conn.query_row("SELECT COUNT(*) FROM credentials;", [], |r| r.get(0)))
        .unwrap_or(0);

    Ok(VaultStatus {
        initialized: row.is_some(),
        unlocked: state.is_unlocked(),
        credential_count: count,
        kdf_m_cost: row.as_ref().map(|r| r.m_cost).unwrap_or(KDF_M_COST),
        kdf_t_cost: row.as_ref().map(|r| r.t_cost).unwrap_or(KDF_T_COST),
        kdf_p_cost: row.as_ref().map(|r| r.p_cost).unwrap_or(KDF_P_COST),
    })
}

pub fn is_initialized(db: &Database) -> Result<bool, VaultError> {
    Ok(load_vault_row(db)?.is_some())
}

/// Creates the vault with the given master password and leaves it unlocked.
pub fn create(db: &Database, state: &mut VaultState, master: &str) -> Result<VaultStatus, VaultError> {
    if master.chars().count() < 8 {
        return Err(VaultError::MasterPasswordTooShort);
    }
    if is_initialized(db)? {
        return Err(VaultError::AlreadyInitialized);
    }

    let mut salt = [0u8; SALT_LEN];
    OsRng.fill_bytes(&mut salt);
    let mut key = derive_key(master, &salt, KDF_M_COST, KDF_T_COST, KDF_P_COST)?;

    let (verifier, verifier_nonce) = encrypt(&key, VERIFIER_PLAINTEXT)?;

    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO credential_vault
                (id, kdf_salt, kdf_m_cost, kdf_t_cost, kdf_p_cost, verifier, verifier_nonce)
             VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6);",
            rusqlite::params![
                &salt[..],
                KDF_M_COST as i64,
                KDF_T_COST as i64,
                KDF_P_COST as i64,
                verifier,
                &verifier_nonce[..]
            ],
        )?;
        Ok(())
    })?;

    state.key = Some(key);
    state.failed_attempts = 0;
    key.zeroize();

    status(db, state)
}

/// Validates the master password and, on success, keeps the derived key in memory.
pub fn unlock(db: &Database, state: &mut VaultState, master: &str) -> Result<VaultStatus, VaultError> {
    let row = load_vault_row(db)?.ok_or(VaultError::NotInitialized)?;

    // Escalating throttle: 0s, 1s, 2s, 4s ... capped at 30s. This runs in-process,
    // so a restart resets it; it exists to blunt interactive guessing, not to
    // replace Argon2id's inherent cost.
    if let Some(until) = state.retry_after {
        let now = std::time::Instant::now();
        if now < until {
            return Err(VaultError::Throttled(
                (until - now).as_secs_f32().ceil() as u64,
            ));
        }
        state.retry_after = None;
    }

    let key = derive_key(master, &row.salt, row.m_cost, row.t_cost, row.p_cost)?;
    let ok = decrypt(&key, &row.verifier, &row.verifier_nonce)
        .map(|v| v == VERIFIER_PLAINTEXT)
        .unwrap_or(false);

    if !ok {
        state.failed_attempts = state.failed_attempts.saturating_add(1);
        let wait_secs: u64 = 1u64
            .checked_shl(state.failed_attempts.saturating_sub(1).min(5))
            .unwrap_or(30)
            .min(30);
        state.retry_after = Some(std::time::Instant::now() + std::time::Duration::from_secs(wait_secs));
        return Err(VaultError::WrongMasterPassword);
    }

    state.failed_attempts = 0;
    state.retry_after = None;
    state.key = Some(key);
    status(db, state)
}

/// Clears the in-memory key. Stored credentials remain encrypted on disk.
pub fn lock(db: &Database, state: &mut VaultState) -> Result<VaultStatus, VaultError> {
    state.lock();
    status(db, state)
}

pub fn list_credentials(
    db: &Database,
    state: &VaultState,
    origin_filter: Option<&str>,
) -> Result<Vec<CredentialSummary>, VaultError> {
    if !state.is_unlocked() {
        return Err(VaultError::Locked);
    }

    let filter = origin_filter.map(normalize_origin);
    db.with_conn(|conn| {
        let mut out = Vec::new();
        let map_row = |row: &rusqlite::Row<'_>| -> rusqlite::Result<CredentialSummary> {
            Ok(CredentialSummary {
                id: row.get(0)?,
                origin: row.get(1)?,
                username: row.get(2)?,
                created_at: row.get(3)?,
                updated_at: row.get(4)?,
                last_used_at: row.get(5)?,
            })
        };

        match filter {
            Some(origin) => {
                let mut stmt = conn.prepare(
                    "SELECT id, origin, username, created_at, updated_at, last_used_at
                     FROM credentials WHERE origin = ?1 ORDER BY username COLLATE NOCASE;",
                )?;
                let rows = stmt.query_map([origin], map_row)?;
                for r in rows {
                    out.push(r?);
                }
            }
            None => {
                let mut stmt = conn.prepare(
                    "SELECT id, origin, username, created_at, updated_at, last_used_at
                     FROM credentials ORDER BY origin COLLATE NOCASE, username COLLATE NOCASE;",
                )?;
                let rows = stmt.query_map([], map_row)?;
                for r in rows {
                    out.push(r?);
                }
            }
        }
        Ok(out)
    })
    .map_err(VaultError::Db)
}

/// Inserts or updates the credential for `(origin, username)`.
pub fn save_credential(
    db: &Database,
    state: &VaultState,
    origin: &str,
    username: &str,
    password: &str,
) -> Result<CredentialSummary, VaultError> {
    let key = state.key_bytes()?;
    let normalized = normalize_origin(origin);
    if normalized.is_empty() {
        return Err(VaultError::Crypto);
    }

    let mut pw = password.to_string();
    let (ct, nonce) = encrypt(&key, pw.as_bytes())?;
    pw.zeroize();

    let id = uuid::Uuid::new_v4().to_string();

    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO credentials (id, origin, username, password_ct, password_nonce)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(origin, username) DO UPDATE SET
                 password_ct = excluded.password_ct,
                 password_nonce = excluded.password_nonce,
                 updated_at = datetime('now');",
            rusqlite::params![
                &id,
                &normalized,
                username,
                ct,
                &nonce[..]
            ],
        )?;
        Ok(())
    })?;

    db.with_conn(|conn| {
        conn.query_row(
            "SELECT id, origin, username, created_at, updated_at, last_used_at
             FROM credentials WHERE origin = ?1 AND username = ?2;",
            rusqlite::params![&normalized, username],
            |row| {
                Ok(CredentialSummary {
                    id: row.get(0)?,
                    origin: row.get(1)?,
                    username: row.get(2)?,
                    created_at: row.get(3)?,
                    updated_at: row.get(4)?,
                    last_used_at: row.get(5)?,
                })
            },
        )
    })
    .map_err(VaultError::Db)
}

/// Returns the decrypted password for one record and marks it as recently used.
pub fn reveal_credential_for_origin(
    db: &Database,
    state: &VaultState,
    id: &str,
    expected_origin: &str,
) -> Result<(String, String), VaultError> {
    let key = state.key_bytes()?;
    let expected_origin = normalize_origin(expected_origin);

    let (origin, username, ct, nonce): (String, String, Vec<u8>, Vec<u8>) = db
        .with_conn(|conn| {
            conn.query_row(
                "SELECT origin, username, password_ct, password_nonce FROM credentials WHERE id = ?1;",
                [id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
        })
        .map_err(VaultError::Db)?;

    if origin != expected_origin {
        return Err(VaultError::OriginMismatch);
    }

    let mut plain = decrypt(&key, &ct, &nonce)?;
    let password = String::from_utf8(plain.clone()).map_err(|_| VaultError::Crypto)?;
    plain.zeroize();

    let _ = db.with_conn(|conn| {
        conn.execute(
            "UPDATE credentials SET last_used_at = datetime('now') WHERE id = ?1;",
            [id],
        )
    });

    Ok((username, password))
}

pub fn reveal_credential(db: &Database, state: &VaultState, id: &str) -> Result<String, VaultError> {
    let key = state.key_bytes()?;

    let (ct, nonce): (Vec<u8>, Vec<u8>) = db
        .with_conn(|conn| {
            conn.query_row(
                "SELECT password_ct, password_nonce FROM credentials WHERE id = ?1;",
                [id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
        })
        .map_err(VaultError::Db)?;

    let mut plain = decrypt(&key, &ct, &nonce)?;
    let password = String::from_utf8(plain.clone()).map_err(|_| VaultError::Crypto)?;
    plain.zeroize();

    let _ = db.with_conn(|conn| {
        conn.execute(
            "UPDATE credentials SET last_used_at = datetime('now') WHERE id = ?1;",
            [id],
        )
    });

    Ok(password)
}

pub fn delete_credential(db: &Database, state: &VaultState, id: &str) -> Result<(), VaultError> {
    if !state.is_unlocked() {
        return Err(VaultError::Locked);
    }
    db.with_conn(|conn| {
        conn.execute("DELETE FROM credentials WHERE id = ?1;", [id])?;
        Ok(())
    })
    .map_err(VaultError::Db)
}

/// Serialises the vault contents to a portable, still-encrypted JSON envelope.
/// Passwords stay encrypted with the same master key, so an export cannot be
/// read without the master password it was created with.
pub fn export_envelope(db: &Database, state: &VaultState) -> Result<String, VaultError> {
    if !state.is_unlocked() {
        return Err(VaultError::Locked);
    }
    let items = db
        .with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT origin, username, password_ct, password_nonce, created_at, updated_at
                 FROM credentials ORDER BY origin;",
            )?;
            let rows = stmt.query_map([], |row| {
                Ok(serde_json::json!({
                    "origin": row.get::<_, String>(0)?,
                    "username": row.get::<_, String>(1)?,
                    "passwordCt": B64.encode(row.get::<_, Vec<u8>>(2)?),
                    "passwordNonce": B64.encode(row.get::<_, Vec<u8>>(3)?),
                    "createdAt": row.get::<_, String>(4)?,
                    "updatedAt": row.get::<_, String>(5)?,
                }))
            })?;
            let mut out = Vec::new();
            for r in rows {
                out.push(r?);
            }
            Ok(out)
        })
        .map_err(VaultError::Db)?;

    Ok(serde_json::json!({
        "format": "velo-vault-v1",
        "exportedAt": chrono::Utc::now().to_rfc3339(),
        "credentials": items,
    })
    .to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_db(tag: &str) -> (Database, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "velo-vault-test-{tag}-{}-{}",
            std::process::id(),
            chrono::Utc::now().timestamp_millis()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        let db = Database::init(&dir).expect("db init");
        (db, dir)
    }

    #[test]
    fn normalizes_origins() {
        assert_eq!(normalize_origin("https://Example.com/login?x=1"), "https://example.com");
        assert_eq!(normalize_origin("http://localhost:3000/a/b"), "http://localhost:3000");
        assert_eq!(normalize_origin("example.org"), "example.org");
    }

    #[test]
    fn rejects_short_master_password() {
        let (db, dir) = temp_db("short");
        let mut state = VaultState::default();
        let err = create(&db, &mut state, "short").unwrap_err();
        assert!(matches!(err, VaultError::MasterPasswordTooShort));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn round_trip_encrypts_password_at_rest() {
        let (db, dir) = temp_db("roundtrip");
        let mut state = VaultState::default();
        create(&db, &mut state, "correct horse battery").expect("create vault");

        let summary = save_credential(&db, &state, "https://example.com/login", "alice", "s3cr3t-Pa55")
            .expect("save");
        assert_eq!(summary.origin, "https://example.com");
        assert_eq!(summary.username, "alice");

        // The vault is unlocked, so the password round-trips.
        let revealed = reveal_credential(&db, &state, &summary.id).expect("reveal");
        assert_eq!(revealed, "s3cr3t-Pa55");

        // Critically: the plaintext must not appear anywhere in the database file.
        let raw = std::fs::read(dir.join("velo.db")).expect("read db");
        let needle = b"s3cr3t-Pa55";
        assert!(
            !raw.windows(needle.len()).any(|w| w == needle),
            "plaintext password leaked into the SQLite file"
        );

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn wrong_master_password_does_not_unlock() {
        let (db, dir) = temp_db("wrongpw");
        let mut state = VaultState::default();
        create(&db, &mut state, "right password here").expect("create");
        lock(&db, &mut state).expect("lock");
        assert!(!state.is_unlocked());

        let err = unlock(&db, &mut state, "totally wrong").unwrap_err();
        assert!(matches!(err, VaultError::WrongMasterPassword));
        assert!(!state.is_unlocked());

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn locked_vault_refuses_operations() {
        let (db, dir) = temp_db("locked");
        let mut state = VaultState::default();
        create(&db, &mut state, "master password 123").expect("create");
        let _ = save_credential(&db, &state, "https://a.test", "u", "p").expect("save");
        lock(&db, &mut state).expect("lock");

        assert!(matches!(
            list_credentials(&db, &state, None).unwrap_err(),
            VaultError::Locked
        ));
        assert!(matches!(
            save_credential(&db, &state, "https://a.test", "u", "p").unwrap_err(),
            VaultError::Locked
        ));

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn save_is_idempotent_per_origin_and_username() {
        let (db, dir) = temp_db("upsert");
        let mut state = VaultState::default();
        create(&db, &mut state, "master password 123").expect("create");

        let a = save_credential(&db, &state, "https://x.test/a", "bob", "old").expect("first");
        let b = save_credential(&db, &state, "https://x.test/b", "bob", "new").expect("second");
        assert_eq!(a.id, b.id, "same origin+username should update in place");

        let list = list_credentials(&db, &state, Some("https://x.test")).expect("list");
        assert_eq!(list.len(), 1);
        assert_eq!(reveal_credential(&db, &state, &b.id).unwrap(), "new");

        let _ = std::fs::remove_dir_all(dir);
    }
}
