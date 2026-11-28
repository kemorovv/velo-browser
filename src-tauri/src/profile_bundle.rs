//! Password-protected portable bundle for a VELO offline profile.
//!
//! The entire JSON payload is encrypted with AES-256-GCM under a key derived
//! from a user-supplied export password using Argon2id. The inner payload also
//! contains the vault's existing encrypted password records, never plaintext.

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use rand::rngs::OsRng;
use rand::RngCore;
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;
use zeroize::Zeroize;
use crate::database::{Database, DbError};

const FORMAT: &str = "velo-profile-v1";
const SALT_LEN: usize = 16;
const NONCE_LEN: usize = 12;
const KEY_LEN: usize = 32;
const M_COST: u32 = 64 * 1024;
const T_COST: u32 = 3;
const P_COST: u32 = 1;

#[derive(Debug, Error)]
pub enum BundleError {
    #[error("Пароль экспорта должен содержать не менее 8 символов.")]
    WeakPassword,
    #[error("Неподдерживаемый формат файла профиля.")]
    UnsupportedFormat,
    #[error("Не удалось расшифровать файл: неверный пароль или повреждённые данные.")]
    Decrypt,
    #[error("Файл профиля повреждён или содержит некорректные данные.")]
    InvalidPayload,
    #[error("Ошибка базы данных: {0}")]
    Db(#[from] DbError),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportResult {
    pub imported_bookmarks: usize,
    pub imported_history: usize,
    pub imported_quick_access: usize,
    pub imported_credentials: usize,
    pub imported_site_preferences: usize,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Envelope {
    format: String,
    kdf: String,
    memory_kib: u32,
    iterations: u32,
    parallelism: u32,
    salt: String,
    nonce: String,
    ciphertext: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Payload {
    settings: Vec<(String, String)>,
    folders: Vec<FolderRow>,
    bookmarks: Vec<BookmarkRow>,
    history: Vec<HistoryRow>,
    quick_access: Vec<QuickAccessRow>,
    credentials: Vec<CredentialRow>,
    site_preferences: Vec<SitePreferenceRow>,
    profile_name: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FolderRow { id: String, name: String, parent_id: Option<String>, sort_order: i64 }
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BookmarkRow { id: String, folder_id: String, title: String, url: String, favicon: Option<String>, sort_order: i64 }
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HistoryRow { url: String, title: String, favicon: Option<String>, visit_count: i64, visited_at: String }
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct QuickAccessRow { id: String, title: String, url: String, favicon: Option<String>, sort_order: i64 }
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CredentialRow { id: String, origin: String, username: String, password_ct: String, password_nonce: String, created_at: String, updated_at: String, last_used_at: Option<String> }
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SitePreferenceRow { origin: String, allow_credentials: bool, allow_autofill: bool, cookies_mode: String, last_seen: String }

fn derive(password: &str, salt: &[u8]) -> Result<[u8; KEY_LEN], BundleError> {
    let params = Params::new(M_COST, T_COST, P_COST, Some(KEY_LEN)).map_err(|_| BundleError::Decrypt)?;
    let argon = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = [0u8; KEY_LEN];
    argon.hash_password_into(password.as_bytes(), salt, &mut key).map_err(|_| BundleError::Decrypt)?;
    Ok(key)
}

pub fn export(db: &Database, password: &str) -> Result<String, BundleError> {
    if password.chars().count() < 8 { return Err(BundleError::WeakPassword); }
    let payload = collect_payload(db)?;
    let bytes = serde_json::to_vec(&payload).map_err(|_| BundleError::InvalidPayload)?;
    let mut salt = [0u8; SALT_LEN];
    let mut nonce = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);
    let mut key = derive(password, &salt)?;
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    let ciphertext = cipher.encrypt(Nonce::from_slice(&nonce), bytes.as_ref()).map_err(|_| BundleError::Decrypt)?;
    key.zeroize();
    let envelope = Envelope {
        format: FORMAT.to_string(), kdf: "Argon2id".to_string(),
        memory_kib: M_COST, iterations: T_COST, parallelism: P_COST,
        salt: B64.encode(salt), nonce: B64.encode(nonce), ciphertext: B64.encode(ciphertext),
    };
    serde_json::to_string_pretty(&envelope).map_err(|_| BundleError::InvalidPayload)
}

pub fn import(db: &Database, password: &str, bundle: &str, replace: bool) -> Result<ImportResult, BundleError> {
    let envelope: Envelope = serde_json::from_str(bundle).map_err(|_| BundleError::InvalidPayload)?;
    if envelope.format != FORMAT || envelope.kdf != "Argon2id" { return Err(BundleError::UnsupportedFormat); }
    // Bound KDF parameters before allocation to avoid malicious bundles causing
    // unreasonable CPU or memory consumption.
    if envelope.memory_kib < 8 * 1024 || envelope.memory_kib > 256 * 1024 || envelope.iterations == 0 || envelope.iterations > 10 || envelope.parallelism == 0 || envelope.parallelism > 8 {
        return Err(BundleError::UnsupportedFormat);
    }
    let salt = B64.decode(envelope.salt).map_err(|_| BundleError::InvalidPayload)?;
    let nonce = B64.decode(envelope.nonce).map_err(|_| BundleError::InvalidPayload)?;
    let ciphertext = B64.decode(envelope.ciphertext).map_err(|_| BundleError::InvalidPayload)?;
    if salt.len() != SALT_LEN || nonce.len() != NONCE_LEN || ciphertext.len() > 128 * 1024 * 1024 { return Err(BundleError::InvalidPayload); }

    // Use parameters recorded in the envelope after strict bounds checks.
    let params = Params::new(envelope.memory_kib, envelope.iterations, envelope.parallelism, Some(KEY_LEN)).map_err(|_| BundleError::UnsupportedFormat)?;
    let argon = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut key = [0u8; KEY_LEN];
    argon.hash_password_into(password.as_bytes(), &salt, &mut key).map_err(|_| BundleError::Decrypt)?;
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key));
    let mut plaintext = cipher.decrypt(Nonce::from_slice(&nonce), ciphertext.as_ref()).map_err(|_| BundleError::Decrypt)?;
    key.zeroize();
    let payload: Payload = serde_json::from_slice(&plaintext).map_err(|_| BundleError::InvalidPayload)?;
    plaintext.zeroize();
    apply_payload(db, payload, replace)
}

fn collect_payload(db: &Database) -> Result<Payload, BundleError> {
    db.with_conn(|conn| {
        let mut settings = Vec::new();
        { let mut s = conn.prepare("SELECT key,value FROM settings ORDER BY key")?; for r in s.query_map([], |r| Ok((r.get(0)?,r.get(1)?)))? { settings.push(r?); } }
        let mut folders = Vec::new();
        { let mut s=conn.prepare("SELECT id,name,parent_id,sort_order FROM bookmark_folders ORDER BY sort_order")?; for r in s.query_map([],|r|Ok(FolderRow{id:r.get(0)?,name:r.get(1)?,parent_id:r.get(2)?,sort_order:r.get(3)?}))?{folders.push(r?);} }
        let mut bookmarks=Vec::new();
        { let mut s=conn.prepare("SELECT id,folder_id,title,url,favicon,sort_order FROM bookmarks ORDER BY sort_order")?; for r in s.query_map([],|r|Ok(BookmarkRow{id:r.get(0)?,folder_id:r.get(1)?,title:r.get(2)?,url:r.get(3)?,favicon:r.get(4)?,sort_order:r.get(5)?}))?{bookmarks.push(r?);} }
        let mut history=Vec::new();
        { let mut s=conn.prepare("SELECT url,title,favicon,visit_count,visited_at FROM history ORDER BY id DESC LIMIT 10000")?; for r in s.query_map([],|r|Ok(HistoryRow{url:r.get(0)?,title:r.get(1)?,favicon:r.get(2)?,visit_count:r.get(3)?,visited_at:r.get(4)?}))?{history.push(r?);} }
        let mut quick_access=Vec::new();
        { let mut s=conn.prepare("SELECT id,title,url,favicon,sort_order FROM quick_access ORDER BY sort_order")?; for r in s.query_map([],|r|Ok(QuickAccessRow{id:r.get(0)?,title:r.get(1)?,url:r.get(2)?,favicon:r.get(3)?,sort_order:r.get(4)?}))?{quick_access.push(r?);} }
        let mut credentials=Vec::new();
        { let mut s=conn.prepare("SELECT id,origin,username,password_ct,password_nonce,created_at,updated_at,last_used_at FROM credentials")?; for r in s.query_map([],|r|Ok(CredentialRow{id:r.get(0)?,origin:r.get(1)?,username:r.get(2)?,password_ct:B64.encode(r.get::<_,Vec<u8>>(3)?),password_nonce:B64.encode(r.get::<_,Vec<u8>>(4)?),created_at:r.get(5)?,updated_at:r.get(6)?,last_used_at:r.get(7)?}))?{credentials.push(r?);} }
        let mut site_preferences=Vec::new();
        { let mut s=conn.prepare("SELECT origin,allow_credentials,allow_autofill,cookies_mode,last_seen FROM site_preferences")?; for r in s.query_map([],|r|Ok(SitePreferenceRow{origin:r.get(0)?,allow_credentials:r.get::<_,i64>(1)?!=0,allow_autofill:r.get::<_,i64>(2)?!=0,cookies_mode:r.get(3)?,last_seen:r.get(4)?}))?{site_preferences.push(r?);} }
        let profile_name=conn.query_row("SELECT value FROM profile_metadata WHERE key='profile_name'",[],|r|r.get(0)).optional()?.unwrap_or_else(||"Мой профиль".to_string());
        Ok(Payload{settings,folders,bookmarks,history,quick_access,credentials,site_preferences,profile_name})
    }).map_err(BundleError::Db)
}

fn apply_payload(db: &Database, payload: Payload, replace: bool) -> Result<ImportResult, BundleError> {
    let result = db.with_tx(|tx| {
        if replace {
            tx.execute("DELETE FROM settings",[])?;
            tx.execute("DELETE FROM bookmarks",[])?;
            tx.execute("DELETE FROM bookmark_folders WHERE id NOT IN ('bar','other')",[])?;
            tx.execute("DELETE FROM history",[])?;
            tx.execute("DELETE FROM quick_access",[])?;
            tx.execute("DELETE FROM credentials",[])?;
            tx.execute("DELETE FROM site_preferences",[])?;
        }
        for (k,v) in &payload.settings { tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=datetime('now')",rusqlite::params![k,v])?; }
        for f in &payload.folders { tx.execute("INSERT INTO bookmark_folders(id,name,parent_id,sort_order) VALUES(?1,?2,?3,?4) ON CONFLICT(id) DO UPDATE SET name=excluded.name,parent_id=excluded.parent_id,sort_order=excluded.sort_order",rusqlite::params![f.id,f.name,f.parent_id,f.sort_order])?; }
        for b in &payload.bookmarks { tx.execute("INSERT INTO bookmarks(id,folder_id,title,url,favicon,sort_order) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET folder_id=excluded.folder_id,title=excluded.title,url=excluded.url,favicon=excluded.favicon,sort_order=excluded.sort_order",rusqlite::params![b.id,b.folder_id,b.title,b.url,b.favicon,b.sort_order])?; }
        for h in &payload.history { tx.execute("INSERT INTO history(url,title,favicon,visit_count,visited_at) VALUES(?1,?2,?3,?4,?5)",rusqlite::params![h.url,h.title,h.favicon,h.visit_count,h.visited_at])?; }
        for q in &payload.quick_access { tx.execute("INSERT INTO quick_access(id,title,url,favicon,sort_order) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(id) DO UPDATE SET title=excluded.title,url=excluded.url,favicon=excluded.favicon,sort_order=excluded.sort_order",rusqlite::params![q.id,q.title,q.url,q.favicon,q.sort_order])?; }
        for c in &payload.credentials { let ct=B64.decode(&c.password_ct).unwrap_or_default(); let nonce=B64.decode(&c.password_nonce).unwrap_or_default(); tx.execute("INSERT INTO credentials(id,origin,username,password_ct,password_nonce,created_at,updated_at,last_used_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(origin,username) DO UPDATE SET password_ct=excluded.password_ct,password_nonce=excluded.password_nonce,updated_at=excluded.updated_at",rusqlite::params![c.id,c.origin,c.username,ct,nonce,c.created_at,c.updated_at,c.last_used_at])?; }
        for p in &payload.site_preferences { tx.execute("INSERT INTO site_preferences(origin,allow_credentials,allow_autofill,cookies_mode,last_seen) VALUES(?1,?2,?3,?4,?5) ON CONFLICT(origin) DO UPDATE SET allow_credentials=excluded.allow_credentials,allow_autofill=excluded.allow_autofill,cookies_mode=excluded.cookies_mode,last_seen=excluded.last_seen",rusqlite::params![p.origin,p.allow_credentials as i64,p.allow_autofill as i64,p.cookies_mode,p.last_seen])?; }
        tx.execute("INSERT INTO profile_metadata(key,value) VALUES('profile_name',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=datetime('now')",[payload.profile_name])?;
        Ok(ImportResult{imported_bookmarks:payload.bookmarks.len(), imported_history:payload.history.len(), imported_quick_access:payload.quick_access.len(), imported_credentials:payload.credentials.len(), imported_site_preferences:payload.site_preferences.len()})
    })?;
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    fn temp_db(tag:&str)->(Database,PathBuf){let d=std::env::temp_dir().join(format!("velo-bundle-{tag}-{}",std::process::id()));let _=std::fs::remove_dir_all(&d);(Database::init(&d).unwrap(),d)}
    #[test]
    fn encrypted_bundle_round_trip_and_wrong_password(){
        let (a,da)=temp_db("a");
        a.with_conn(|c| c.execute("INSERT INTO bookmarks(id,folder_id,title,url) VALUES('b','bar','Private title','https://example.com')",[])).unwrap();
        a.with_conn(|c| c.execute("INSERT INTO credentials(id,origin,username,password_ct,password_nonce) VALUES('c','https://example.com','alice',x'001122',x'00112233445566778899aabb')",[])).unwrap();
        let bundle=export(&a,"portable-export-password").unwrap();
        assert!(!bundle.contains("Private title"));
        assert!(!bundle.contains("alice"));
        assert!(matches!(import(&a,"wrong-password",&bundle,false),Err(BundleError::InvalidPayload)|Err(BundleError::Decrypt)));
        let (b,db)=temp_db("b");
        let result=import(&b,"portable-export-password",&bundle,false).unwrap();
        assert_eq!(result.imported_bookmarks,1);assert_eq!(result.imported_credentials,1);
        let ct:Vec<u8>=b.with_conn(|c|c.query_row("SELECT password_ct FROM credentials WHERE id='c'",[],|r|r.get(0))).unwrap();
        assert_eq!(ct,vec![0,0x11,0x22]);
        let _=std::fs::remove_dir_all(da);let _=std::fs::remove_dir_all(db);
    }
}
