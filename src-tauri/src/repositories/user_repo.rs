use sqlx::{Row, SqlitePool};

use crate::error::AppError;
use crate::models::auth::{Role, UserAuthRecord, UserRow};

pub async fn count_users(pool: &SqlitePool) -> Result<i64, AppError> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(pool)
        .await?;
    Ok(count)
}

pub async fn count_active_admins(pool: &SqlitePool) -> Result<i64, AppError> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM users u \
         INNER JOIN roles r ON r.id = u.role_id \
         WHERE r.name = 'ADMIN' AND u.is_active = 1",
    )
    .fetch_one(pool)
    .await?;
    Ok(count)
}

pub async fn find_auth_by_email(
    pool: &SqlitePool,
    email: &str,
) -> Result<Option<UserAuthRecord>, AppError> {
    let row = sqlx::query(
        "SELECT u.id, u.email, u.first_name, u.last_name, u.password_hash, \
                r.name AS role_name, u.is_active \
         FROM users u \
         INNER JOIN roles r ON r.id = u.role_id \
         WHERE u.email = ?1",
    )
    .bind(email)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| UserAuthRecord {
        id: r.get("id"),
        email: r.get("email"),
        first_name: r.get("first_name"),
        last_name: r.get("last_name"),
        password_hash: r.get("password_hash"),
        role_name: r.get("role_name"),
        is_active: r.get::<i64, _>("is_active") == 1,
    }))
}

pub async fn find_auth_by_id(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Option<UserAuthRecord>, AppError> {
    let row = sqlx::query(
        "SELECT u.id, u.email, u.first_name, u.last_name, u.password_hash, \
                r.name AS role_name, u.is_active \
         FROM users u \
         INNER JOIN roles r ON r.id = u.role_id \
         WHERE u.id = ?1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|r| UserAuthRecord {
        id: r.get("id"),
        email: r.get("email"),
        first_name: r.get("first_name"),
        last_name: r.get("last_name"),
        password_hash: r.get("password_hash"),
        role_name: r.get("role_name"),
        is_active: r.get::<i64, _>("is_active") == 1,
    }))
}

pub async fn find_user_row_by_id(
    pool: &SqlitePool,
    user_id: i64,
) -> Result<Option<UserRow>, AppError> {
    let row = sqlx::query(
        "SELECT u.id, u.email, u.first_name, u.last_name, r.name AS role_name, \
                u.is_active, u.last_login_at, u.created_at, u.updated_at \
         FROM users u \
         INNER JOIN roles r ON r.id = u.role_id \
         WHERE u.id = ?1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?;

    row.map(map_user_row).transpose()
}

pub async fn list_users(pool: &SqlitePool) -> Result<Vec<UserRow>, AppError> {
    let rows = sqlx::query(
        "SELECT u.id, u.email, u.first_name, u.last_name, r.name AS role_name, \
                u.is_active, u.last_login_at, u.created_at, u.updated_at \
         FROM users u \
         INNER JOIN roles r ON r.id = u.role_id \
         ORDER BY u.is_active DESC, u.created_at ASC, u.id ASC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(map_user_row).collect()
}

pub async fn create_user(
    pool: &SqlitePool,
    email: &str,
    first_name: &str,
    last_name: &str,
    password_hash: &str,
    role_id: i64,
) -> Result<i64, AppError> {
    let res = sqlx::query(
        "INSERT INTO users (email, first_name, last_name, password_hash, role_id, is_active) \
         VALUES (?1, ?2, ?3, ?4, ?5, 1)",
    )
    .bind(email)
    .bind(first_name)
    .bind(last_name)
    .bind(password_hash)
    .bind(role_id)
    .execute(pool)
    .await
    .map_err(map_unique_email_error)?;

    Ok(res.last_insert_rowid())
}

pub async fn update_user(
    pool: &SqlitePool,
    user_id: i64,
    email: &str,
    first_name: &str,
    last_name: &str,
    role_id: i64,
) -> Result<u64, AppError> {
    let res = sqlx::query(
        "UPDATE users \
         SET email = ?1, first_name = ?2, last_name = ?3, role_id = ?4, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?5",
    )
    .bind(email)
    .bind(first_name)
    .bind(last_name)
    .bind(role_id)
    .bind(user_id)
    .execute(pool)
    .await
    .map_err(map_unique_email_error)?;

    Ok(res.rows_affected())
}

pub async fn update_password_hash(
    pool: &SqlitePool,
    user_id: i64,
    password_hash: &str,
) -> Result<u64, AppError> {
    let res = sqlx::query(
        "UPDATE users \
         SET password_hash = ?1, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?2",
    )
    .bind(password_hash)
    .bind(user_id)
    .execute(pool)
    .await?;

    Ok(res.rows_affected())
}

pub async fn set_user_active(
    pool: &SqlitePool,
    user_id: i64,
    is_active: bool,
) -> Result<u64, AppError> {
    let res = sqlx::query(
        "UPDATE users \
         SET is_active = ?1, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?2",
    )
    .bind(if is_active { 1_i64 } else { 0_i64 })
    .bind(user_id)
    .execute(pool)
    .await?;

    Ok(res.rows_affected())
}

pub async fn update_last_login_at(pool: &SqlitePool, user_id: i64) -> Result<String, AppError> {
    let timestamp: String = sqlx::query_scalar(
        "UPDATE users \
         SET last_login_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?1 \
         RETURNING last_login_at",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await?;

    Ok(timestamp)
}

fn map_user_row(r: sqlx::sqlite::SqliteRow) -> Result<UserRow, AppError> {
    let role_name: String = r.get("role_name");
    let role = Role::from_db_str(&role_name)
        .ok_or_else(|| AppError::Internal(format!("Unknown role in database: {role_name}")))?;

    Ok(UserRow {
        id: r.get::<i64, _>("id") as i32,
        email: r.get("email"),
        first_name: r.get("first_name"),
        last_name: r.get("last_name"),
        role,
        is_active: r.get::<i64, _>("is_active") == 1,
        last_login_at: r.get("last_login_at"),
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    })
}

fn map_unique_email_error(err: sqlx::Error) -> AppError {
    if let sqlx::Error::Database(db_err) = &err {
        if db_err
            .message()
            .contains("UNIQUE constraint failed: users.email")
        {
            return AppError::Conflict {
                message: "An account with this email already exists.".to_string(),
            };
        }
    }
    AppError::Database(err)
}
