use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use sqlx::SqlitePool;

use crate::error::AppError;
use crate::infra::backup::{build_backup_filename, create_sqlite_backup, validate_backup_path};
use crate::models::auth::Session;
use crate::models::integrations::{
    BackupHistoryRow, BackupSettingsRow, UpdateBackupSettingsRequest,
};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    backup_repo::{self, NewBackupHistory},
};

const ALLOWED_FREQUENCIES: &[&str] = &["DAILY", "WEEKLY", "MONTHLY", "HOURLY", "NEVER"];

pub fn default_backup_dir(db_path: &Path) -> PathBuf {
    db_path
        .parent()
        .map(|p| p.join("backups"))
        .unwrap_or_else(|| PathBuf::from("backups"))
}

pub async fn get_or_init_settings(
    pool: &SqlitePool,
    db_path: &Path,
) -> Result<BackupSettingsRow, AppError> {
    if let Some(existing) = backup_repo::get_settings(pool).await? {
        return Ok(existing);
    }
    let default_dir = default_backup_dir(db_path).to_string_lossy().to_string();
    backup_repo::upsert_settings(pool, &default_dir, false, "DAILY", 6).await
}

pub async fn update_settings(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateBackupSettingsRequest,
) -> Result<BackupSettingsRow, AppError> {
    let location = req.backup_location.trim();
    if location.is_empty() {
        return Err(AppError::Validation {
            field: "backup_location".to_string(),
            message: "Backup folder path is required.".to_string(),
        });
    }
    let freq = req.backup_frequency.trim().to_uppercase();
    if !ALLOWED_FREQUENCIES.contains(&freq.as_str()) {
        return Err(AppError::Validation {
            field: "backup_frequency".to_string(),
            message: "Invalid backup frequency.".to_string(),
        });
    }
    if !(1..=24).contains(&req.hourly_interval) {
        return Err(AppError::Validation {
            field: "hourly_interval".to_string(),
            message: "Hourly interval must be between 1 and 24.".to_string(),
        });
    }

    let updated = backup_repo::upsert_settings(
        pool,
        location,
        req.auto_backup_enabled,
        &freq,
        req.hourly_interval,
    )
    .await?;

    audit_log_repo::insert_audit_log_exec(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "BACKUP",
            action: "BACKUP_SETTINGS_UPDATED",
            target_entity: Some("backup_settings"),
            target_id: Some(1),
            details: Some(&format!(
                "auto={}, freq={}, interval={}h",
                updated.auto_backup_enabled, updated.backup_frequency, updated.hourly_interval
            )),
        },
    )
    .await?;

    Ok(updated)
}

pub async fn run_manual_backup(
    pool: &SqlitePool,
    db_path: &Path,
    actor: &Session,
    backup_location_override: Option<&str>,
) -> Result<BackupHistoryRow, AppError> {
    let settings = get_or_init_settings(pool, db_path).await?;
    let selected_location = backup_location_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&settings.backup_location);
    let base_dir = PathBuf::from(selected_location);
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let filename = build_backup_filename(&ts.to_string());
    let target = validate_backup_path(&base_dir, &filename).map_err(|msg| AppError::Validation {
        field: "backup_location".to_string(),
        message: msg,
    })?;
    let raw_target = target.to_string_lossy().to_string();
    let target_str = raw_target
        .strip_prefix(r"\\?\")
        .unwrap_or(&raw_target)
        .to_string();

    let row = match create_sqlite_backup(pool, &target).await {
        Ok(size) => {
            backup_repo::touch_last_backup_at(pool).await?;
            let saved = backup_repo::insert_history(
                pool,
                NewBackupHistory {
                    status: "SUCCESS",
                    backup_name: &filename,
                    backup_size: Some(size),
                    file_location: &target_str,
                    backup_type: "MANUAL",
                    notes: Some("Verified with PRAGMA integrity_check"),
                },
            )
            .await?;

            audit_log_repo::insert_audit_log_exec(
                pool,
                NewAuditLog {
                    actor_user_id: Some(i64::from(actor.user_id)),
                    actor_name: &actor.display_name,
                    actor_role: actor.role.as_str(),
                    category: "BACKUP",
                    action: "BACKUP_CREATED",
                    target_entity: Some("backup_history"),
                    target_id: Some(i64::from(saved.id)),
                    details: Some(&format!("Created {filename} ({size} bytes)")),
                },
            )
            .await?;
            saved
        }
        Err(err_msg) => {
            let saved = backup_repo::insert_history(
                pool,
                NewBackupHistory {
                    status: "FAILURE",
                    backup_name: &filename,
                    backup_size: None,
                    file_location: &target_str,
                    backup_type: "MANUAL",
                    notes: Some(&err_msg),
                },
            )
            .await?;
            return Err(AppError::Internal(format!(
                "Backup failed (log #{id}): {err_msg}",
                id = saved.id
            )));
        }
    };

    Ok(row)
}

pub async fn list_history(
    pool: &SqlitePool,
    limit: Option<i32>,
) -> Result<Vec<BackupHistoryRow>, AppError> {
    let clamped = i64::from(limit.unwrap_or(50).clamp(1, 200));
    backup_repo::list_history(pool, clamped).await
}
