use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::master_data::ServiceRow;

fn map_service(r: sqlx::sqlite::SqliteRow) -> ServiceRow {
    ServiceRow {
        id: r.get::<i64, _>("id") as i32,
        code: r.get("code"),
        display_name: r.get("display_name"),
        description: r.get("description"),
        unit_price_centavos: r.get::<i64, _>("unit_price_centavos") as i32,
        is_active: r.get::<i64, _>("is_active") == 1,
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    }
}

pub async fn list_services(pool: &SqlitePool) -> Result<Vec<ServiceRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, code, display_name, description, unit_price_centavos, is_active, created_at, updated_at \
         FROM services ORDER BY id ASC",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows.into_iter().map(map_service).collect())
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

    Ok(row.map(map_service))
}

pub async fn update_service(
    pool: &SqlitePool,
    id: i64,
    display_name: &str,
    description: Option<&str>,
    unit_price_centavos: i64,
    is_active: bool,
) -> Result<bool, AppError> {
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
    .execute(pool)
    .await?;

    Ok(res.rows_affected() > 0)
}
