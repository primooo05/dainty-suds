use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::orders::AddonOption;
use crate::repositories::checked_i32;

/// Lists sellable addon products (catalog prices + current stock) for the POS.
pub async fn list_addon_options(pool: &SqlitePool) -> Result<Vec<AddonOption>, AppError> {
    let rows = sqlx::query(
        "SELECT id, addon_code, product_name, unit_price_centavos, track_stock, quantity \
         FROM products \
         WHERE is_addon = 1 AND status != 'DISCONTINUED' \
         ORDER BY product_name ASC",
    )
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            Ok(AddonOption {
                id: checked_i32(r.get("id"), "product_id")?,
                addon_code: r.get("addon_code"),
                name: r.get("product_name"),
                unit_price_centavos: checked_i32(r.get("unit_price_centavos"), "unit_price")?,
                track_stock: r.get::<i64, _>("track_stock") == 1,
                quantity: checked_i32(r.get("quantity"), "quantity")?,
            })
        })
        .collect()
}

/// Machines currently holding laundry (order tracking still `RECEIVED` or `ONGOING`).
pub async fn list_occupied_machines<'e, E>(executor: E) -> Result<Vec<i64>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let rows: Vec<i64> = sqlx::query_scalar(
        "SELECT DISTINCT o.washing_machine_no \
         FROM orders o \
         INNER JOIN order_tracking ot ON ot.order_id = o.id \
         WHERE o.washing_machine_no IS NOT NULL \
           AND ot.status IN ('RECEIVED', 'ONGOING') \
         ORDER BY o.washing_machine_no ASC",
    )
    .fetch_all(executor)
    .await?;
    Ok(rows)
}

/// Counts orders placed today (local time) by the same customer for the same service.
/// Uses half-open UTC bounds so SQLite can range-scan `idx_orders_order_date`.
pub async fn count_same_service_today<'e, E>(
    executor: E,
    customer_id: i64,
    service_id: i64,
) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM orders \
         WHERE customer_id = ?1 AND service_id = ?2 \
           AND order_date >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc') \
           AND order_date < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc')",
    )
    .bind(customer_id)
    .bind(service_id)
    .fetch_one(executor)
    .await?;
    Ok(count)
}

pub struct NewOrder<'a> {
    pub customer_id: i64,
    pub staff_id: i64,
    pub service_id: i64,
    pub service_name_snapshot: &'a str,
    pub service_price_centavos: i64,
    pub washing_machine_no: i64,
    pub garment_type: Option<&'a str>,
    pub rush: bool,
    pub delivery_type: &'a str,
    pub payment_type: &'a str,
    pub discount_type: &'a str,
    pub weight_grams: i64,
    pub subtotal_centavos: i64,
    pub discount_centavos: i64,
    pub total_centavos: i64,
    pub receipt_email: Option<&'a str>,
    pub reference_number: Option<&'a str>,
}

/// Inserts an order row and returns `(id, order_date)`.
pub async fn insert_order<'e, E>(executor: E, o: NewOrder<'_>) -> Result<(i64, String), AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let row = sqlx::query(
        "INSERT INTO orders \
         (customer_id, staff_id, service_id, service_name_snapshot, service_price_centavos, \
          washing_machine_no, garment_type, rush, delivery_type, payment_type, discount_type, \
          weight_grams, subtotal_centavos, discount_centavos, total_centavos, receipt_email, \
          reference_number) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17) \
         RETURNING id, order_date",
    )
    .bind(o.customer_id)
    .bind(o.staff_id)
    .bind(o.service_id)
    .bind(o.service_name_snapshot)
    .bind(o.service_price_centavos)
    .bind(o.washing_machine_no)
    .bind(o.garment_type)
    .bind(i64::from(o.rush))
    .bind(o.delivery_type)
    .bind(o.payment_type)
    .bind(o.discount_type)
    .bind(o.weight_grams)
    .bind(o.subtotal_centavos)
    .bind(o.discount_centavos)
    .bind(o.total_centavos)
    .bind(o.receipt_email)
    .bind(o.reference_number)
    .fetch_one(executor)
    .await?;

    Ok((row.get("id"), row.get("order_date")))
}

pub async fn insert_order_addon<'e, E>(
    executor: E,
    order_id: i64,
    product_id: i64,
    addon_name_snapshot: &str,
    quantity: i64,
    unit_price_centavos: i64,
    total_price_centavos: i64,
) -> Result<(), AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    sqlx::query(
        "INSERT INTO order_addons \
         (order_id, product_id, addon_name_snapshot, quantity, unit_price_centavos, total_price_centavos) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
    )
    .bind(order_id)
    .bind(product_id)
    .bind(addon_name_snapshot)
    .bind(quantity)
    .bind(unit_price_centavos)
    .bind(total_price_centavos)
    .execute(executor)
    .await?;
    Ok(())
}

pub struct NewTransaction<'a> {
    pub order_id: i64,
    pub customer_id: i64,
    pub staff_id: i64,
    pub payment_method: &'a str,
    pub amount_centavos: i64,
    pub cost_centavos: i64,
    pub discount_centavos: i64,
    pub loyalty_points_used: i64,
    pub loyalty_points_earned: i64,
}

pub async fn insert_transaction<'e, E>(executor: E, t: NewTransaction<'_>) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO transactions \
         (order_id, customer_id, staff_id, payment_method, amount_centavos, cost_centavos, \
          discount_centavos, loyalty_points_used, loyalty_points_earned) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) \
         RETURNING id",
    )
    .bind(t.order_id)
    .bind(t.customer_id)
    .bind(t.staff_id)
    .bind(t.payment_method)
    .bind(t.amount_centavos)
    .bind(t.cost_centavos)
    .bind(t.discount_centavos)
    .bind(t.loyalty_points_used)
    .bind(t.loyalty_points_earned)
    .fetch_one(executor)
    .await?;
    Ok(id)
}
