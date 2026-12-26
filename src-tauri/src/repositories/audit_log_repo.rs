use sqlx::{Executor, Sqlite, SqlitePool};

use crate::error::AppError;

pub struct NewAuditLog<'a> {
    pub actor_user_id: Option<i64>,
    pub actor_name: &'a str,
    pub actor_role: &'a str,
    pub category: &'a str,
    pub action: &'a str,
    pub target_entity: Option<&'a str>,
    pub target_id: Option<i64>,
    pub details: Option<&'a str>,
}

/// Inserts an immutable audit log entry.
/// Callers must never pass plaintext passwords or password hashes in `details`.
pub async fn insert_audit_log(pool: &SqlitePool, entry: NewAuditLog<'_>) -> Result<i64, AppError> {
    insert_audit_log_exec(pool, entry).await
}

/// Same as `insert_audit_log`, accepting a pool or an active transaction.
pub async fn insert_audit_log_exec<'e, E>(
    executor: E,
    entry: NewAuditLog<'_>,
) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "INSERT INTO audit_logs \
         (actor_user_id, actor_name, actor_role, category, action, target_entity, target_id, details) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
    )
    .bind(entry.actor_user_id)
    .bind(entry.actor_name)
    .bind(entry.actor_role)
    .bind(entry.category)
    .bind(entry.action)
    .bind(entry.target_entity)
    .bind(entry.target_id)
    .bind(entry.details)
    .execute(executor)
    .await?;

    Ok(res.last_insert_rowid())
}
