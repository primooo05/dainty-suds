use sqlx::{Row, SqlitePool};

use crate::error::AppError;
use crate::models::master_data::{CategoryRow, CategorySummary};

fn map_category(r: sqlx::sqlite::SqliteRow) -> CategoryRow {
    CategoryRow {
        id: r.get::<i64, _>("id") as i32,
        code: r.get("code"),
        display_name: r.get("display_name"),
        is_active: r.get::<i64, _>("is_active") == 1,
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    }
}

pub async fn list_categories(
    pool: &SqlitePool,
    include_inactive: bool,
) -> Result<Vec<CategoryRow>, AppError> {
    let sql = if include_inactive {
        "SELECT id, code, display_name, is_active, created_at, updated_at \
         FROM product_categories ORDER BY display_name ASC"
    } else {
        "SELECT id, code, display_name, is_active, created_at, updated_at \
         FROM product_categories WHERE is_active = 1 ORDER BY display_name ASC"
    };
    let rows = sqlx::query(sql).fetch_all(pool).await?;
    Ok(rows.into_iter().map(map_category).collect())
}

pub async fn find_category_by_id(
    pool: &SqlitePool,
    id: i64,
) -> Result<Option<CategoryRow>, AppError> {
    let row = sqlx::query(
        "SELECT id, code, display_name, is_active, created_at, updated_at \
         FROM product_categories WHERE id = ?1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(map_category))
}

pub async fn insert_category(
    pool: &SqlitePool,
    code: &str,
    display_name: &str,
) -> Result<i64, AppError> {
    let res = sqlx::query("INSERT INTO product_categories (code, display_name) VALUES (?1, ?2)")
        .bind(code)
        .bind(display_name)
        .execute(pool)
        .await
        .map_err(|err| match &err {
            sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
                message: format!("Category '{display_name}' ({code}) already exists."),
            },
            _ => AppError::Database(err),
        })?;
    Ok(res.last_insert_rowid())
}

pub async fn update_category(
    pool: &SqlitePool,
    id: i64,
    display_name: &str,
    is_active: bool,
) -> Result<bool, AppError> {
    let res = sqlx::query(
        "UPDATE product_categories \
         SET display_name = ?1, is_active = ?2, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?3",
    )
    .bind(display_name)
    .bind(i64::from(is_active))
    .bind(id)
    .execute(pool)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!("Category '{display_name}' already exists."),
        },
        _ => AppError::Database(err),
    })?;
    Ok(res.rows_affected() > 0)
}

/// Aggregates active non-discontinued stock quantities per category.
/// Includes active categories (even at 0), inactive categories with remaining stock > 0,
/// and an "Uncategorized" bucket when uncategorized active products exist.
pub async fn list_category_summaries(pool: &SqlitePool) -> Result<Vec<CategorySummary>, AppError> {
    let rows = sqlx::query(
        "SELECT pc.id AS category_id, pc.code, pc.display_name, \
                COALESCE(SUM(CASE WHEN p.status != 'DISCONTINUED' THEN p.quantity ELSE 0 END), 0) AS total_qty \
         FROM product_categories pc \
         LEFT JOIN products p ON p.category_id = pc.id \
         GROUP BY pc.id, pc.code, pc.display_name, pc.is_active \
         HAVING pc.is_active = 1 OR total_qty > 0 \
         ORDER BY pc.id ASC",
    )
    .fetch_all(pool)
    .await?;

    let mut summaries: Vec<CategorySummary> = rows
        .into_iter()
        .map(|r| CategorySummary {
            category_id: Some(r.get::<i64, _>("category_id") as i32),
            code: r.get("code"),
            display_name: r.get("display_name"),
            total_qty: r.get::<i64, _>("total_qty") as i32,
        })
        .collect();

    let uncat_row = sqlx::query(
        "SELECT COUNT(*) AS prod_count, COALESCE(SUM(quantity), 0) AS total_qty \
         FROM products \
         WHERE category_id IS NULL AND status != 'DISCONTINUED'",
    )
    .fetch_one(pool)
    .await?;

    let uncat_count: i64 = uncat_row.get("prod_count");
    if uncat_count > 0 {
        summaries.push(CategorySummary {
            category_id: None,
            code: "UNCATEGORIZED".to_string(),
            display_name: "Uncategorized".to_string(),
            total_qty: uncat_row.get::<i64, _>("total_qty") as i32,
        });
    }

    Ok(summaries)
}
