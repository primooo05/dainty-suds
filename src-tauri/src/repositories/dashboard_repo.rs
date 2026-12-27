use sqlx::{Row, SqlitePool};

use crate::error::AppError;
use crate::models::analytics::{RevenueGranularity, RevenuePoint, TopServiceRow};
use crate::models::master_data::{LowStockProductRow, ProductStatus};
use crate::repositories::checked_i32;

pub struct DashboardKpis {
    pub total_customers: i64,
    pub total_orders: i64,
    pub total_earnings_centavos: i64,
    pub total_profit_centavos: i64,
    pub total_discount_centavos: i64,
    pub low_stock_count: i64,
}

pub async fn get_kpis(pool: &SqlitePool) -> Result<DashboardKpis, AppError> {
    let row = sqlx::query(
        "SELECT \
            (SELECT COUNT(*) FROM customers) AS total_customers, \
            (SELECT COUNT(*) FROM orders) AS total_orders, \
            COALESCE(SUM(t.amount_centavos), 0) AS total_earnings_centavos, \
            COALESCE(SUM(t.profit_centavos), 0) AS total_profit_centavos, \
            COALESCE(SUM(t.discount_centavos), 0) AS total_discount_centavos, \
            (SELECT COUNT(*) FROM products \
             WHERE track_stock = 1 AND status != 'DISCONTINUED' AND quantity <= reorder_threshold) AS low_stock_count \
         FROM transactions t",
    )
    .fetch_one(pool)
    .await?;

    Ok(DashboardKpis {
        total_customers: row.get("total_customers"),
        total_orders: row.get("total_orders"),
        total_earnings_centavos: row.get("total_earnings_centavos"),
        total_profit_centavos: row.get("total_profit_centavos"),
        total_discount_centavos: row.get("total_discount_centavos"),
        low_stock_count: row.get("low_stock_count"),
    })
}

pub async fn get_low_stock_preview(
    pool: &SqlitePool,
    limit: i64,
) -> Result<Vec<LowStockProductRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, product_name, category_id, category_code, category_name, \
                quantity, reorder_threshold, status, supplier_name, supplier_phone \
         FROM v_low_stock_products \
         ORDER BY quantity ASC, product_name ASC \
         LIMIT ?1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            let status_raw: String = r.get("status");
            let status = ProductStatus::from_db_str(&status_raw).ok_or_else(|| {
                AppError::Internal(format!("Unknown product status: {status_raw}"))
            })?;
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
                status,
                supplier_name: r.get("supplier_name"),
                supplier_phone: r.get("supplier_phone"),
            })
        })
        .collect()
}

pub async fn get_top_services(
    pool: &SqlitePool,
    limit: i64,
) -> Result<Vec<TopServiceRow>, AppError> {
    let rows = sqlx::query(
        "SELECT service_id, service_name_snapshot AS service_name, \
                COUNT(*) AS order_count, \
                COALESCE(SUM(total_centavos), 0) AS revenue_centavos \
         FROM orders \
         GROUP BY service_id, service_name_snapshot \
         ORDER BY order_count DESC, revenue_centavos DESC \
         LIMIT ?1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            Ok(TopServiceRow {
                service_id: checked_i32(r.get("service_id"), "service_id")?,
                service_name: r.get("service_name"),
                order_count: checked_i32(r.get("order_count"), "order_count")?,
                revenue_centavos: checked_i32(r.get("revenue_centavos"), "revenue_centavos")?,
            })
        })
        .collect()
}

/// Returns `(bucket_strftime_fmt, lower_bound_expr, cte_start_expr, cte_end_expr, cte_step_expr)`
/// for half-open indexed bounds and contiguous zero-filled buckets.
/// Lower bounds are computed from `'now', 'localtime'` and converted to UTC so
/// SQLite can range-scan `idx_transactions_date` and `idx_customers_created_at`
/// without wrapping the indexed column.
fn granularity_sql(
    granularity: RevenueGranularity,
) -> (
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
) {
    match granularity {
        RevenueGranularity::Daily => (
            "%Y-%m-%d",
            "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '-29 days', 'utc')",
            "date('now', 'localtime', 'start of day', '-29 days')",
            "date('now', 'localtime', 'start of day')",
            "'+1 day'",
        ),
        // Step daily over the 84-day window and take DISTINCT `%Y-W%W` so year-boundary
        // partial weeks match SQLite's grouping expression exactly.
        RevenueGranularity::Weekly => (
            "%Y-W%W",
            "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '-83 days', 'utc')",
            "date('now', 'localtime', 'start of day', '-83 days')",
            "date('now', 'localtime', 'start of day')",
            "'+1 day'",
        ),
        RevenueGranularity::Monthly => (
            "%Y-%m",
            "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of month', '-11 months', 'utc')",
            "date('now', 'localtime', 'start of month', '-11 months')",
            "date('now', 'localtime', 'start of month')",
            "'+1 month'",
        ),
        RevenueGranularity::Yearly => (
            "%Y",
            "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of year', '-4 years', 'utc')",
            "date('now', 'localtime', 'start of year', '-4 years')",
            "date('now', 'localtime', 'start of year')",
            "'+1 year'",
        ),
    }
}

pub async fn get_revenue_series(
    pool: &SqlitePool,
    granularity: RevenueGranularity,
) -> Result<Vec<RevenuePoint>, AppError> {
    let (fmt, lower_bound_expr, cte_start, cte_end, cte_step) = granularity_sql(granularity);
    let sql = format!(
        "WITH RECURSIVE buckets(d) AS ( \
             SELECT {cte_start} \
             UNION ALL \
             SELECT date(d, {cte_step}) \
             FROM buckets \
             WHERE d < {cte_end} \
         ), \
         labels AS ( \
             SELECT DISTINCT strftime('{fmt}', d) AS bucket FROM buckets \
         ), \
         agg AS ( \
             SELECT strftime('{fmt}', transaction_date, 'localtime') AS bucket, \
                    COALESCE(SUM(amount_centavos), 0) AS amount_centavos, \
                    COUNT(*) AS order_count \
             FROM transactions \
             WHERE transaction_date >= {lower_bound_expr} \
               AND transaction_date < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc') \
             GROUP BY bucket \
         ) \
         SELECT l.bucket, \
                COALESCE(agg.amount_centavos, 0) AS amount_centavos, \
                COALESCE(agg.order_count, 0) AS order_count \
         FROM labels l \
         LEFT JOIN agg ON agg.bucket = l.bucket \
         ORDER BY l.bucket ASC"
    );

    let rows = sqlx::query(sqlx::AssertSqlSafe(sql))
        .fetch_all(pool)
        .await?;
    rows.into_iter()
        .map(|r| {
            Ok(RevenuePoint {
                label: r.get("bucket"),
                amount_centavos: checked_i32(r.get("amount_centavos"), "amount_centavos")?,
                order_count: checked_i32(r.get("order_count"), "order_count")?,
            })
        })
        .collect()
}

pub async fn get_customer_series(
    pool: &SqlitePool,
    granularity: RevenueGranularity,
) -> Result<Vec<f64>, AppError> {
    let (fmt, lower_bound_expr, cte_start, cte_end, cte_step) = granularity_sql(granularity);
    let sql = format!(
        "WITH RECURSIVE buckets(d) AS ( \
             SELECT {cte_start} \
             UNION ALL \
             SELECT date(d, {cte_step}) \
             FROM buckets \
             WHERE d < {cte_end} \
         ), \
         labels AS ( \
             SELECT DISTINCT strftime('{fmt}', d) AS bucket FROM buckets \
         ), \
         agg AS ( \
             SELECT strftime('{fmt}', created_at, 'localtime') AS bucket, \
                    COUNT(*) AS customer_count \
             FROM customers \
             WHERE created_at >= {lower_bound_expr} \
               AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc') \
             GROUP BY bucket \
         ) \
         SELECT COALESCE(agg.customer_count, 0) AS customer_count \
         FROM labels l \
         LEFT JOIN agg ON agg.bucket = l.bucket \
         ORDER BY l.bucket ASC"
    );

    let rows = sqlx::query(sqlx::AssertSqlSafe(sql))
        .fetch_all(pool)
        .await?;
    Ok(rows
        .into_iter()
        .map(|r| r.get::<i64, _>("customer_count") as f64)
        .collect())
}
