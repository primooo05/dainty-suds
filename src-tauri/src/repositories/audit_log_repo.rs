use sqlx::{Executor, QueryBuilder, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::analytics::AuditLogFilter;
use crate::models::auth::AuditLogRow;
use crate::repositories::{checked_i32, escape_like_pattern, push_date_bounds};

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
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO audit_logs \
         (actor_user_id, actor_name, actor_role, category, action, target_entity, target_id, details) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) \
         RETURNING id",
    )
    .bind(entry.actor_user_id)
    .bind(entry.actor_name)
    .bind(entry.actor_role)
    .bind(entry.category)
    .bind(entry.action)
    .bind(entry.target_entity)
    .bind(entry.target_id)
    .bind(entry.details)
    .fetch_one(executor)
    .await?;

    Ok(id)
}

fn push_filters(qb: &mut QueryBuilder<Sqlite>, filter: &AuditLogFilter) {
    if let Some(search) = filter.search.as_deref() {
        let pattern = escape_like_pattern(search);
        qb.push(" AND (")
            .push("actor_name LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("action LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("COALESCE(details, '') LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("COALESCE(target_entity, '') LIKE ")
            .push_bind(pattern)
            .push(" ESCAPE '\\')");
    }
    if let Some(category) = filter.category.as_deref() {
        qb.push(" AND category = ").push_bind(category.to_string());
    }
    if let Some(action) = filter.action.as_deref() {
        qb.push(" AND action = ").push_bind(action.to_string());
    }
    if let Some(role) = filter.actor_role.as_deref() {
        qb.push(" AND actor_role = ").push_bind(role.to_string());
    }
    push_date_bounds(
        qb,
        "created_at",
        filter.date_from.clone(),
        filter.date_to.clone(),
    );
}

pub async fn list_audit_logs(
    pool: &SqlitePool,
    filter: &AuditLogFilter,
    limit: i64,
    offset: i64,
) -> Result<(Vec<AuditLogRow>, i64), AppError> {
    let mut count_qb = QueryBuilder::<Sqlite>::new("SELECT COUNT(*) FROM audit_logs WHERE 1 = 1");
    push_filters(&mut count_qb, filter);
    let total: i64 = count_qb.build_query_scalar().fetch_one(pool).await?;

    let mut data_qb = QueryBuilder::<Sqlite>::new(
        "SELECT id, actor_user_id, actor_name, actor_role, category, action, \
                target_entity, target_id, details, created_at \
         FROM audit_logs \
         WHERE 1 = 1",
    );
    push_filters(&mut data_qb, filter);
    data_qb
        .push(" ORDER BY created_at DESC, id DESC LIMIT ")
        .push_bind(limit)
        .push(" OFFSET ")
        .push_bind(offset);

    let rows = data_qb.build().fetch_all(pool).await?;
    let items = rows
        .into_iter()
        .map(|r| {
            Ok(AuditLogRow {
                id: checked_i32(r.get("id"), "audit_log_id")?,
                actor_user_id: r
                    .get::<Option<i64>, _>("actor_user_id")
                    .map(|v| checked_i32(v, "actor_user_id"))
                    .transpose()?,
                actor_name: r.get("actor_name"),
                actor_role: r.get("actor_role"),
                category: r.get("category"),
                action: r.get("action"),
                target_entity: r.get("target_entity"),
                target_id: r
                    .get::<Option<i64>, _>("target_id")
                    .map(|v| checked_i32(v, "target_id"))
                    .transpose()?,
                details: r.get("details"),
                created_at: r.get("created_at"),
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    Ok((items, total))
}

pub async fn count_summary(pool: &SqlitePool) -> Result<(i64, i64), AppError> {
    let row = sqlx::query(
        "SELECT \
            (SELECT COUNT(*) FROM audit_logs \
             WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc') \
               AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc')) AS today_count, \
            (SELECT COUNT(*) FROM audit_logs) AS total_count",
    )
    .fetch_one(pool)
    .await?;

    Ok((row.get("today_count"), row.get("total_count")))
}
