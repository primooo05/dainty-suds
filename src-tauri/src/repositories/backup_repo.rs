use sqlx::{Row, SqlitePool};

use crate::error::AppError;
use crate::models::integrations::{BackupHistoryRow, BackupSettingsRow};
use crate::repositories::checked_i32;

pub struct NewBackupHistory<'a> {
    pub status: &'a str,
    pub backup_name: &'a str,
    pub backup_size: Option<i64>,
    pub file_location: &'a str,
    pub backup_type: &'a str,
    pub notes: Option<&'a str>,
}

pub async fn get_settings(pool: &SqlitePool) -> Result<Option<BackupSettingsRow>, AppError> {
    let row = sqlx::query(
        "SELECT backup_location, auto_backup_enabled, backup_frequency, \
                hourly_interval, last_backup_at, updated_at \
         FROM backup_settings WHERE id = 1",
    )
    .fetch_optional(pool)
    .await?;

    let Some(r) = row else {
        return Ok(None);
    };
    let enabled: i64 = r.get("auto_backup_enabled");
    let hourly: i64 = r.get("hourly_interval");

    Ok(Some(BackupSettingsRow {
        backup_location: r.get("backup_location"),
        auto_backup_enabled: enabled != 0,
        backup_frequency: r.get("backup_frequency"),
        hourly_interval: checked_i32(hourly, "hourly_interval")?,
        last_backup_at: r.get("last_backup_at"),
        updated_at: r.get("updated_at"),
    }))
}

pub async fn upsert_settings(
    pool: &SqlitePool,
    backup_location: &str,
    auto_backup_enabled: bool,
    backup_frequency: &str,
    hourly_interval: i32,
) -> Result<BackupSettingsRow, AppError> {
    sqlx::query(
        "INSERT INTO backup_settings \
            (id, backup_location, auto_backup_enabled, backup_frequency, hourly_interval, updated_at) \
         VALUES (1, ?1, ?2, ?3, ?4, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) \
         ON CONFLICT(id) DO UPDATE SET \
            backup_location = excluded.backup_location, \
            auto_backup_enabled = excluded.auto_backup_enabled, \
            backup_frequency = excluded.backup_frequency, \
            hourly_interval = excluded.hourly_interval, \
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')",
    )
    .bind(backup_location)
    .bind(if auto_backup_enabled { 1_i64 } else { 0_i64 })
    .bind(backup_frequency)
    .bind(i64::from(hourly_interval))
    .execute(pool)
    .await?;

    get_settings(pool)
        .await?
        .ok_or_else(|| AppError::Internal("Failed to reload backup settings.".to_string()))
}

pub async fn touch_last_backup_at(pool: &SqlitePool) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE backup_settings \
         SET last_backup_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = 1",
    )
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn insert_history(
    pool: &SqlitePool,
    entry: NewBackupHistory<'_>,
) -> Result<BackupHistoryRow, AppError> {
    let id = sqlx::query_scalar::<_, i64>(
        "INSERT INTO backup_history \
            (timestamp_start, timestamp_end, status, backup_name, backup_size, \
             file_location, backup_type, notes) \
         VALUES (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), \
                 strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), \
                 ?1, ?2, ?3, ?4, ?5, ?6) \
         RETURNING id",
    )
    .bind(entry.status)
    .bind(entry.backup_name)
    .bind(entry.backup_size)
    .bind(entry.file_location)
    .bind(entry.backup_type)
    .bind(entry.notes)
    .fetch_one(pool)
    .await?;

    find_history_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::Internal("Failed to reload backup history row.".to_string()))
}

pub async fn find_history_by_id(
    pool: &SqlitePool,
    id: i64,
) -> Result<Option<BackupHistoryRow>, AppError> {
    let row = sqlx::query(
        "SELECT id, timestamp_start, timestamp_end, status, backup_name, \
                backup_size, file_location, backup_type, notes \
         FROM backup_history WHERE id = ?1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    row.map(map_history_row).transpose()
}

pub async fn list_history(pool: &SqlitePool, limit: i64) -> Result<Vec<BackupHistoryRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, timestamp_start, timestamp_end, status, backup_name, \
                backup_size, file_location, backup_type, notes \
         FROM backup_history \
         ORDER BY timestamp_start DESC, id DESC \
         LIMIT ?1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(map_history_row).collect()
}

fn map_history_row(r: sqlx::sqlite::SqliteRow) -> Result<BackupHistoryRow, AppError> {
    let id: i64 = r.get("id");
    let size_opt: Option<i64> = r.get("backup_size");
    // Clamp > i32::MAX sizes cleanly instead of failing deserialization.
    let backup_size = size_opt.map(|s| i32::try_from(s).unwrap_or(i32::MAX));
    Ok(BackupHistoryRow {
        id: checked_i32(id, "backup_history_id")?,
        timestamp_start: r.get("timestamp_start"),
        timestamp_end: r.get("timestamp_end"),
        status: r.get("status"),
        backup_name: r.get("backup_name"),
        backup_size,
        file_location: r.get("file_location"),
        backup_type: r.get("backup_type"),
        notes: r.get("notes"),
    })
}
