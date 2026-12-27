use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::master_data::{
    InventoryMovementRow, LowStockProductRow, MovementType, ProductRow, ProductStatus,
};
use crate::repositories::checked_i32;

fn parse_status(raw: String) -> Result<ProductStatus, AppError> {
    ProductStatus::from_db_str(&raw)
        .ok_or_else(|| AppError::Internal(format!("Unknown product status: {raw}")))
}

fn map_product(r: sqlx::sqlite::SqliteRow) -> Result<ProductRow, AppError> {
    Ok(ProductRow {
        id: checked_i32(r.get("id"), "product_id")?,
        addon_code: r.get("addon_code"),
        product_name: r.get("product_name"),
        category_id: r
            .get::<Option<i64>, _>("category_id")
            .map(|v| checked_i32(v, "category_id"))
            .transpose()?,
        category_code: r.get("category_code"),
        category_name: r.get("category_name"),
        supplier_id: r
            .get::<Option<i64>, _>("supplier_id")
            .map(|v| checked_i32(v, "supplier_id"))
            .transpose()?,
        supplier_name: r.get("supplier_name"),
        supplier_phone: r.get("supplier_phone"),
        cost_centavos: checked_i32(r.get("cost_centavos"), "cost_centavos")?,
        unit_price_centavos: checked_i32(r.get("unit_price_centavos"), "unit_price_centavos")?,
        quantity: checked_i32(r.get("quantity"), "quantity")?,
        reorder_threshold: checked_i32(r.get("reorder_threshold"), "reorder_threshold")?,
        track_stock: r.get::<i64, _>("track_stock") == 1,
        is_addon: r.get::<i64, _>("is_addon") == 1,
        status: parse_status(r.get("status"))?,
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    })
}

const PRODUCT_SELECT: &str = "SELECT p.id, p.addon_code, p.product_name, \
     p.category_id, pc.code AS category_code, pc.display_name AS category_name, \
     p.supplier_id, s.name AS supplier_name, s.phone_number AS supplier_phone, \
     p.cost_centavos, p.unit_price_centavos, p.quantity, p.reorder_threshold, \
     p.track_stock, p.is_addon, p.status, p.created_at, p.updated_at \
     FROM products p \
     LEFT JOIN product_categories pc ON pc.id = p.category_id \
     LEFT JOIN suppliers s ON s.id = p.supplier_id";

pub async fn list_products(
    pool: &SqlitePool,
    include_discontinued: bool,
) -> Result<Vec<ProductRow>, AppError> {
    let query = if include_discontinued {
        format!("{PRODUCT_SELECT} ORDER BY p.product_name ASC")
    } else {
        format!("{PRODUCT_SELECT} WHERE p.status != 'DISCONTINUED' ORDER BY p.product_name ASC")
    };

    let rows = sqlx::query(sqlx::AssertSqlSafe(query))
        .fetch_all(pool)
        .await?;
    rows.into_iter().map(map_product).collect()
}

pub async fn find_product_by_id<'e, E>(executor: E, id: i64) -> Result<Option<ProductRow>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let sql = format!("{PRODUCT_SELECT} WHERE p.id = ?1");
    let row = sqlx::query(sqlx::AssertSqlSafe(sql))
        .bind(id)
        .fetch_optional(executor)
        .await?;
    row.map(map_product).transpose()
}

/// Bulk-fetches products by ID using bound placeholders (avoids N+1 queries).
pub async fn find_products_by_ids<'e, E>(
    executor: E,
    ids: &[i64],
) -> Result<Vec<ProductRow>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let placeholders = (1..=ids.len())
        .map(|i| format!("?{i}"))
        .collect::<Vec<_>>()
        .join(", ");
    let sql = format!("{PRODUCT_SELECT} WHERE p.id IN ({placeholders})");
    let mut query = sqlx::query(sqlx::AssertSqlSafe(sql));
    for id in ids {
        query = query.bind(*id);
    }
    let rows = query.fetch_all(executor).await?;
    rows.into_iter().map(map_product).collect()
}

pub async fn list_low_stock_products(
    pool: &SqlitePool,
) -> Result<Vec<LowStockProductRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, product_name, category_id, category_code, category_name, quantity, reorder_threshold, status, supplier_name, supplier_phone \
         FROM v_low_stock_products \
         ORDER BY quantity ASC, product_name ASC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            Ok(LowStockProductRow {
                id: checked_i32(r.get("id"), "product_id")?,
                product_name: r.get("product_name"),
                category_id: r
                    .get::<Option<i64>, _>("category_id")
                    .map(|v| checked_i32(v, "category_id"))
                    .transpose()?,
                category_code: r.get("category_code"),
                category_name: r.get("category_name"),
                quantity: checked_i32(r.get("quantity"), "quantity")?,
                reorder_threshold: checked_i32(r.get("reorder_threshold"), "reorder_threshold")?,
                status: parse_status(r.get("status"))?,
                supplier_name: r.get("supplier_name"),
                supplier_phone: r.get("supplier_phone"),
            })
        })
        .collect()
}

pub async fn count_low_stock_products(pool: &SqlitePool) -> Result<i64, AppError> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM products \
         WHERE track_stock = 1 AND status != 'DISCONTINUED' AND quantity <= reorder_threshold",
    )
    .fetch_one(pool)
    .await?;
    Ok(count)
}

pub struct NewProduct<'a> {
    pub addon_code: Option<&'a str>,
    pub product_name: &'a str,
    pub category_id: Option<i64>,
    pub supplier_id: Option<i64>,
    pub cost_centavos: i64,
    pub unit_price_centavos: i64,
    pub quantity: i64,
    pub reorder_threshold: i64,
    pub track_stock: bool,
    pub is_addon: bool,
    pub status: &'a str,
}

pub async fn insert_product<'e, E>(executor: E, item: NewProduct<'_>) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO products \
         (addon_code, product_name, category_id, supplier_id, cost_centavos, unit_price_centavos, \
          quantity, reorder_threshold, track_stock, is_addon, status) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) \
         RETURNING id",
    )
    .bind(item.addon_code)
    .bind(item.product_name)
    .bind(item.category_id)
    .bind(item.supplier_id)
    .bind(item.cost_centavos)
    .bind(item.unit_price_centavos)
    .bind(item.quantity)
    .bind(item.reorder_threshold)
    .bind(i64::from(item.track_stock))
    .bind(i64::from(item.is_addon))
    .bind(item.status)
    .fetch_one(executor)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!(
                "Product name or addon code already exists for '{}'.",
                item.product_name
            ),
        },
        _ => AppError::Database(err),
    })?;

    Ok(id)
}

#[allow(clippy::too_many_arguments)]
pub async fn update_product<'e, E>(
    executor: E,
    id: i64,
    addon_code: Option<&str>,
    product_name: &str,
    category_id: Option<i64>,
    supplier_id: Option<i64>,
    cost_centavos: i64,
    unit_price_centavos: i64,
    reorder_threshold: i64,
    track_stock: bool,
    is_addon: bool,
    status: &str,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE products \
         SET addon_code = ?1, product_name = ?2, category_id = ?3, supplier_id = ?4, \
             cost_centavos = ?5, unit_price_centavos = ?6, reorder_threshold = ?7, \
             track_stock = ?8, is_addon = ?9, status = ?10, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?11",
    )
    .bind(addon_code)
    .bind(product_name)
    .bind(category_id)
    .bind(supplier_id)
    .bind(cost_centavos)
    .bind(unit_price_centavos)
    .bind(reorder_threshold)
    .bind(i64::from(track_stock))
    .bind(i64::from(is_addon))
    .bind(status)
    .bind(id)
    .execute(executor)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!("Product name or addon code already exists for '{product_name}'."),
        },
        _ => AppError::Database(err),
    })?;

    Ok(res.rows_affected() > 0)
}

/// Atomically adjusts product stock only if resulting quantity remains `>= 0`.
/// Returns `Some((old_qty, new_qty))` on success, or `None` if insufficient stock / missing product.
pub async fn atomic_adjust_stock<'e, E>(
    executor: E,
    product_id: i64,
    delta_qty: i64,
) -> Result<Option<(i64, i64)>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let row = sqlx::query(
        "UPDATE products \
         SET quantity = quantity + ?1, \
             status = CASE \
                 WHEN status = 'DISCONTINUED' THEN 'DISCONTINUED' \
                 WHEN track_stock = 0 THEN 'AVAILABLE' \
                 WHEN quantity + ?1 <= 0 THEN 'OUT_OF_STOCK' \
                 WHEN quantity + ?1 <= reorder_threshold THEN 'LOW_STOCK' \
                 ELSE 'AVAILABLE' \
             END, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?2 \
           AND status != 'DISCONTINUED' \
           AND quantity + ?1 >= 0 \
         RETURNING quantity - ?1 AS old_quantity, quantity AS new_quantity",
    )
    .bind(delta_qty)
    .bind(product_id)
    .fetch_optional(executor)
    .await?;

    Ok(row.map(|r| (r.get("old_quantity"), r.get("new_quantity"))))
}

pub async fn set_product_status<'e, E>(
    executor: E,
    product_id: i64,
    status: &str,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE products \
         SET status = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?2",
    )
    .bind(status)
    .bind(product_id)
    .execute(executor)
    .await?;

    Ok(res.rows_affected() > 0)
}

#[allow(clippy::too_many_arguments)]
pub async fn insert_inventory_movement<'e, E>(
    executor: E,
    product_id: i64,
    user_id: Option<i64>,
    order_id: Option<i64>,
    movement_type: MovementType,
    delta_qty: i64,
    old_quantity: i64,
    new_quantity: i64,
    reason: Option<&str>,
) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO inventory_movements \
         (product_id, user_id, order_id, movement_type, delta_qty, old_quantity, new_quantity, reason) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) \
         RETURNING id",
    )
    .bind(product_id)
    .bind(user_id)
    .bind(order_id)
    .bind(movement_type.as_str())
    .bind(delta_qty)
    .bind(old_quantity)
    .bind(new_quantity)
    .bind(reason)
    .fetch_one(executor)
    .await?;

    Ok(id)
}

pub async fn list_inventory_movements(
    pool: &SqlitePool,
    product_id: i64,
    limit: i64,
) -> Result<Vec<InventoryMovementRow>, AppError> {
    let rows = sqlx::query(
        "SELECT m.id, m.product_id, m.user_id, \
                TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) AS actor_name, \
                m.order_id, m.movement_type, m.delta_qty, m.old_quantity, m.new_quantity, \
                m.reason, m.created_at \
         FROM inventory_movements m \
         LEFT JOIN users u ON u.id = m.user_id \
         WHERE m.product_id = ?1 \
         ORDER BY m.id DESC \
         LIMIT ?2",
    )
    .bind(product_id)
    .bind(limit)
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            let mt_str: String = r.get("movement_type");
            let movement_type = MovementType::from_db_str(&mt_str)
                .ok_or_else(|| AppError::Internal(format!("Unknown movement type: {mt_str}")))?;
            let actor_raw: Option<String> = r.get("actor_name");
            let actor_name = actor_raw.filter(|s| !s.trim().is_empty());
            Ok(InventoryMovementRow {
                id: checked_i32(r.get("id"), "movement_id")?,
                product_id: checked_i32(r.get("product_id"), "product_id")?,
                user_id: r
                    .get::<Option<i64>, _>("user_id")
                    .map(|v| checked_i32(v, "user_id"))
                    .transpose()?,
                actor_name,
                order_id: r
                    .get::<Option<i64>, _>("order_id")
                    .map(|v| checked_i32(v, "order_id"))
                    .transpose()?,
                movement_type,
                delta_qty: checked_i32(r.get("delta_qty"), "delta_qty")?,
                old_quantity: checked_i32(r.get("old_quantity"), "old_quantity")?,
                new_quantity: checked_i32(r.get("new_quantity"), "new_quantity")?,
                reason: r.get("reason"),
                created_at: r.get("created_at"),
            })
        })
        .collect()
}
