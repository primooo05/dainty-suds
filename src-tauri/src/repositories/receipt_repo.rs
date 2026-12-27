use sqlx::{Row, SqlitePool};

use crate::error::AppError;
use crate::infra::receipt::{ReceiptAddonLine, ReceiptData};

const RUSH_FEE_CENTAVOS: i64 = 5_000;

/// Loads immutable order snapshot fields for HTML receipt generation.
pub async fn load_receipt_data(
    pool: &SqlitePool,
    order_id: i64,
) -> Result<Option<ReceiptData>, AppError> {
    let row = sqlx::query(
        "SELECT o.id, o.order_date, o.service_name_snapshot, o.service_price_centavos, \
                o.washing_machine_no, o.garment_type, o.rush, o.delivery_type, \
                o.payment_type, o.weight_grams, o.subtotal_centavos, o.discount_centavos, \
                o.total_centavos, o.receipt_email, \
                TRIM(c.first_name || ' ' || c.last_name) AS customer_name, \
                c.email AS customer_email, c.phone_number, c.address, \
                COALESCE(t.loyalty_points_used, 0) AS loyalty_points_used, \
                COALESCE(t.loyalty_points_earned, 0) AS loyalty_points_earned \
         FROM orders o \
         JOIN customers c ON c.id = o.customer_id \
         LEFT JOIN transactions t ON t.order_id = o.id \
         WHERE o.id = ?1",
    )
    .bind(order_id)
    .fetch_optional(pool)
    .await?;

    let Some(r) = row else {
        return Ok(None);
    };

    let addon_rows = sqlx::query(
        "SELECT addon_name_snapshot, quantity, unit_price_centavos, total_price_centavos \
         FROM order_addons \
         WHERE order_id = ?1 \
         ORDER BY id ASC",
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;

    let addons = addon_rows
        .into_iter()
        .map(|ar| ReceiptAddonLine {
            name: ar.get("addon_name_snapshot"),
            quantity: ar.get::<i64, _>("quantity") as i32,
            unit_price_centavos: ar.get("unit_price_centavos"),
            line_total_centavos: ar.get("total_price_centavos"),
        })
        .collect();

    let rush_flag: i64 = r.get("rush");
    let weight_grams: i64 = r.get("weight_grams");
    let weight_kg = Some(format!(
        "{}.{:02}",
        weight_grams / 1000,
        (weight_grams % 1000) / 10
    ));
    let receipt_email: Option<String> = r.get("receipt_email");
    let customer_email: Option<String> = r.get("customer_email");

    Ok(Some(ReceiptData {
        order_id: r.get("id"),
        order_date: r.get("order_date"),
        customer_name: r.get("customer_name"),
        customer_email: receipt_email.or(customer_email),
        customer_phone: r.get("phone_number"),
        customer_address: r.get("address"),
        service_name: r.get("service_name_snapshot"),
        service_price_centavos: r.get("service_price_centavos"),
        weight_kg,
        garment_type: r
            .get::<Option<String>, _>("garment_type")
            .unwrap_or_else(|| "MIXED".to_string()),
        rush_fee_centavos: if rush_flag != 0 {
            RUSH_FEE_CENTAVOS
        } else {
            0
        },
        addons,
        subtotal_centavos: r.get("subtotal_centavos"),
        discount_centavos: r.get("discount_centavos"),
        total_centavos: r.get("total_centavos"),
        payment_method: r.get("payment_type"),
        washing_machine: r
            .get::<Option<i64>, _>("washing_machine_no")
            .unwrap_or(0) as i32,
        delivery_type: r.get("delivery_type"),
        loyalty_points_used: r.get::<i64, _>("loyalty_points_used") as i32,
        loyalty_points_earned: r.get::<i64, _>("loyalty_points_earned") as i32,
    }))
}
