use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::master_data::ServiceRow;
use crate::repositories::checked_i32;

fn map_service(r: sqlx::sqlite::SqliteRow) -> Result<ServiceRow, AppError> {
    Ok(ServiceRow {
        id: checked_i32(r.get("id"), "service_id")?,
        code: r.get("code"),
        display_name: r.get("display_name"),
        description: r.get("description"),
        unit_price_centavos: checked_i32(r.get("unit_price_centavos"), "unit_price_centavos")?,
        is_active: r.get::<i64, _>("is_active") == 1,
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    })
}

pub async fn list_services(pool: &SqlitePool) -> Result<Vec<ServiceRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, code, display_name, description, unit_price_centavos, is_active, created_at, updated_at \
         FROM services ORDER BY id ASC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(map_service).collect()
}

pub async fn list_active_services(pool: &SqlitePool) -> Result<Vec<ServiceRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, code, display_name, description, unit_price_centavos, is_active, created_at, updated_at \
         FROM services WHERE is_active = 1 ORDER BY id ASC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter().map(map_service).collect()
}

pub async fn find_service_by_id<'e, E>(executor: E, id: i64) -> Result<Option<ServiceRow>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let row = sqlx::query(
        "SELECT id, code, display_name, description, unit_price_centavos, is_active, created_at, updated_at \
         FROM services WHERE id = ?1",
    )
    .bind(id)
    .fetch_optional(executor)
    .await?;

    row.map(map_service).transpose()
}

pub async fn update_service<'e, E>(
    executor: E,
    id: i64,
    display_name: &str,
    description: Option<&str>,
    unit_price_centavos: i64,
    is_active: bool,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE services \
         SET display_name = ?1, description = ?2, unit_price_centavos = ?3, is_active = ?4, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?5",
    )
    .bind(display_name)
    .bind(description)
    .bind(unit_price_centavos)
    .bind(i64::from(is_active))
    .bind(id)
    .execute(executor)
    .await?;

    Ok(res.rows_affected() > 0)
}
