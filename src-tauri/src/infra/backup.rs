//! Safe embedded SQLite backup using `VACUUM INTO ?` and `PRAGMA integrity_check`.
//! Never blindly copies a live WAL-mode database file.

use std::path::{Component, Path, PathBuf};

use sqlx::sqlite::SqliteConnectOptions;
use sqlx::{ConnectOptions, SqlitePool};

/// Generates a filesystem-safe backup filename with UTC timestamp.
pub fn build_backup_filename(timestamp_compact: &str) -> String {
    let safe_ts: String = timestamp_compact
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    format!("dainty_suds_backup_{safe_ts}.db")
}

/// Validates that `candidate` is a `.db` file strictly inside `base_dir`
/// without path traversal (`..`) components.
pub fn validate_backup_path(base_dir: &Path, filename: &str) -> Result<PathBuf, String> {
    let trimmed = filename.trim();
    if trimmed.is_empty() {
        return Err("Backup filename cannot be empty.".to_string());
    }
    let rel = Path::new(trimmed);
    if rel.is_absolute()
        || rel
            .components()
            .any(|c| !matches!(c, Component::Normal(_)))
    {
        return Err("Backup filename must be a simple file name without paths.".to_string());
    }
    let ext = rel
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or_default();
    if !ext.eq_ignore_ascii_case("db") {
        return Err("Backup file must have a .db extension.".to_string());
    }

    std::fs::create_dir_all(base_dir)
        .map_err(|e| format!("Failed to create backup directory: {e}"))?;
    let canonical_base = base_dir
        .canonicalize()
        .map_err(|e| format!("Invalid backup directory: {e}"))?;
    let target = canonical_base.join(rel);
    if target.parent() != Some(canonical_base.as_path()) {
        return Err("Backup target escapes configured backup directory.".to_string());
    }
    Ok(target)
}

/// Formats a path for SQLite `VACUUM INTO`, stripping Windows verbatim `\\?\` prefix
/// which SQLite's VFS can mishandle when creating new files.
fn sqlite_path_str(path: &Path) -> Result<String, String> {
    let raw = path
        .to_str()
        .ok_or_else(|| "Backup path contains invalid Unicode.".to_string())?;
    #[cfg(windows)]
    if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        return Ok(stripped.to_string());
    }
    Ok(raw.to_string())
}

/// Creates a consistent SQLite snapshot using `VACUUM INTO ?` and verifies it.
/// Returns the written file size in bytes.
pub async fn create_sqlite_backup(pool: &SqlitePool, target_path: &Path) -> Result<i64, String> {
    if target_path.exists() {
        return Err("Backup file already exists.".to_string());
    }
    let path_str = sqlite_path_str(target_path)?;

    sqlx::query("VACUUM INTO ?1")
        .bind(&path_str)
        .execute(pool)
        .await
        .map_err(|e| format!("SQLite VACUUM INTO failed: {e}"))?;

    let verify_path = Path::new(&path_str);
    if !verify_path.is_file() {
        return Err(format!(
            "VACUUM INTO returned Ok but file not found at: {path_str}"
        ));
    }
    verify_sqlite_integrity(verify_path).await?;

    let metadata = std::fs::metadata(verify_path)
        .map_err(|e| format!("Failed to inspect backup file: {e}"))?;
    let size = i64::try_from(metadata.len()).unwrap_or(i64::MAX);
    if size <= 0 {
        return Err("Backup file is empty.".to_string());
    }
    Ok(size)
}

/// Opens a standalone SQLite file read-only and verifies `PRAGMA integrity_check;`.
pub async fn verify_sqlite_integrity(db_path: &Path) -> Result<(), String> {
    if !db_path.is_file() {
        return Err("Database file does not exist.".to_string());
    }
    let opts = SqliteConnectOptions::new()
        .filename(db_path)
        .read_only(true);
    let mut conn = opts
        .connect()
        .await
        .map_err(|e| format!("Failed to open backup for verification: {e}"))?;

    let result: String = sqlx::query_scalar("PRAGMA integrity_check;")
        .fetch_one(&mut conn)
        .await
        .map_err(|e| format!("Integrity check query failed: {e}"))?;

    if result.eq_ignore_ascii_case("ok") {
        Ok(())
    } else {
        Err(format!("Backup integrity check failed: {result}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_path_traversal_and_bad_extensions() {
        let dir = std::env::temp_dir().join("dainty_suds_backup_path_test");
        assert!(validate_backup_path(&dir, "../evil.db").is_err());
        assert!(validate_backup_path(&dir, "sub/file.db").is_err());
        assert!(validate_backup_path(&dir, "backup.sql").is_err());
        assert!(validate_backup_path(&dir, "").is_err());
        assert!(validate_backup_path(&dir, "valid_2026.db").is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn vacuum_into_creates_verified_backup() {
        let dir = std::env::temp_dir().join(format!(
            "dainty_suds_vacuum_test_{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("mkdir");
        let source = dir.join("source.db");
        let pool = crate::db::init_pool(&source).await.expect("file pool");
        let target = validate_backup_path(&dir, "test_snapshot.db").expect("path");

        let size = create_sqlite_backup(&pool, &target).await.expect("backup");
        assert!(size > 0);
        assert!(target.exists());

        pool.close().await;
        let _ = std::fs::remove_dir_all(&dir);
    }
}
