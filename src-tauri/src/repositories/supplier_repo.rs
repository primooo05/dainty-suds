use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::master_data::SupplierRow;
use crate::repositories::checked_i32;

fn map_supplier(r: sqlx::sqlite::SqliteRow) -> Result<SupplierRow, AppError> {
    Ok(SupplierRow {
        id: checked_i32(r.get("id"), "supplier_id")?,
        name: r.get("name"),
        phone_number: r.get("phone_number"),
        email: r.get("email"),
        address: r.get("address"),
        is_active: r.get::<i64, _>("is_active") == 1,
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    })
}

pub async fn list_suppliers(pool: &SqlitePool) -> Result<Vec<SupplierRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, name, phone_number, email, address, is_active, created_at, updated_at \
         FROM suppliers ORDER BY name ASC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(map_supplier).collect()
}

pub async fn find_supplier_by_id(
    pool: &SqlitePool,
    id: i64,
) -> Result<Option<SupplierRow>, AppError> {
    let row = sqlx::query(
        "SELECT id, name, phone_number, email, address, is_active, created_at, updated_at \
         FROM suppliers WHERE id = ?1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;

    row.map(map_supplier).transpose()
}

pub async fn insert_supplier<'e, E>(
    executor: E,
    name: &str,
    phone_number: Option<&str>,
    email: Option<&str>,
    address: Option<&str>,
) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO suppliers (name, phone_number, email, address) VALUES (?1, ?2, ?3, ?4) \
         RETURNING id",
    )
    .bind(name)
    .bind(phone_number)
    .bind(email)
    .bind(address)
    .fetch_one(executor)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!("Supplier '{name}' already exists."),
        },
        _ => AppError::Database(err),
    })?;

    Ok(id)
}

pub async fn update_supplier<'e, E>(
    executor: E,
    id: i64,
    name: &str,
    phone_number: Option<&str>,
    email: Option<&str>,
    address: Option<&str>,
    is_active: bool,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE suppliers \
         SET name = ?1, phone_number = ?2, email = ?3, address = ?4, is_active = ?5, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?6",
    )
    .bind(name)
    .bind(phone_number)
    .bind(email)
    .bind(address)
    .bind(i64::from(is_active))
    .bind(id)
    .execute(executor)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!("Supplier '{name}' already exists."),
        },
        _ => AppError::Database(err),
    })?;

    Ok(res.rows_affected() > 0)
}
