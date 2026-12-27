use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::analytics::{
    DashboardSummary, ForecastPoint, ForecastResult, ForecastTarget, RevenueGranularity,
};
use crate::repositories::{checked_i32, dashboard_repo};

const LOW_STOCK_PREVIEW_LIMIT: i64 = 8;
const TOP_SERVICES_LIMIT: i64 = 5;

pub async fn get_dashboard_summary(
    pool: &SqlitePool,
    granularity: RevenueGranularity,
) -> Result<DashboardSummary, AppError> {
    let kpis = dashboard_repo::get_kpis(pool).await?;
    let low_stock_items =
        dashboard_repo::get_low_stock_preview(pool, LOW_STOCK_PREVIEW_LIMIT).await?;
    let top_services = dashboard_repo::get_top_services(pool, TOP_SERVICES_LIMIT).await?;
    let revenue_series = dashboard_repo::get_revenue_series(pool, granularity).await?;

    Ok(DashboardSummary {
        total_customers: checked_i32(kpis.total_customers, "total_customers")?,
        total_orders: checked_i32(kpis.total_orders, "total_orders")?,
        total_earnings_centavos: checked_i32(
            kpis.total_earnings_centavos,
            "total_earnings_centavos",
        )?,
        total_profit_centavos: checked_i32(kpis.total_profit_centavos, "total_profit_centavos")?,
        total_discount_centavos: checked_i32(
            kpis.total_discount_centavos,
            "total_discount_centavos",
        )?,
        low_stock_count: checked_i32(kpis.low_stock_count, "low_stock_count")?,
        low_stock_items,
        top_services,
        revenue_series,
        granularity,
    })
}

fn forecast_horizon(granularity: RevenueGranularity) -> (usize, &'static str) {
    match granularity {
        RevenueGranularity::Daily => (7, "Day"),
        RevenueGranularity::Weekly => (4, "Week"),
        RevenueGranularity::Monthly => (6, "Month"),
        RevenueGranularity::Yearly => (1, "Year"),
    }
}

/// Computes offline OLS linear regression over evenly spaced historical points.
/// Guards against `<2` points and zero variance (`denominator == 0`, fixing reference NaN bug).
/// For `ForecastTarget::Revenue`, values are in centavos.
pub fn compute_forecast(
    values: &[f64],
    target: ForecastTarget,
    granularity: RevenueGranularity,
) -> Result<ForecastResult, AppError> {
    let n = values.len();
    let historical_points = checked_i32(
        i64::try_from(n)
            .map_err(|_| AppError::Internal("historical_points exceeds i64 range.".to_string()))?,
        "historical_points",
    )?;
    if n < 2 {
        return Ok(ForecastResult {
            target,
            granularity,
            has_sufficient_data: false,
            historical_points,
            slope: 0.0,
            next_value: 0.0,
            points: Vec::new(),
        });
    }

    let n_f = n as f64;
    let mean_x = (n_f + 1.0) / 2.0;
    let mean_y = values.iter().sum::<f64>() / n_f;

    let mut numerator = 0.0;
    let mut denominator = 0.0;
    for (idx, &y) in values.iter().enumerate() {
        let dx = (idx + 1) as f64 - mean_x;
        numerator += dx * (y - mean_y);
        denominator += dx * dx;
    }

    let (slope, intercept) = if denominator.abs() < f64::EPSILON {
        (0.0, mean_y)
    } else {
        let s = numerator / denominator;
        (s, mean_y - s * mean_x)
    };

    let (periods_ahead, prefix) = forecast_horizon(granularity);
    let points: Vec<ForecastPoint> = (1..=periods_ahead)
        .map(|i| {
            let raw = intercept + slope * (n_f + i as f64);
            let clamped = (raw.max(0.0) * 100.0).round() / 100.0;
            ForecastPoint {
                label: format!("{prefix} +{i}"),
                predicted_value: clamped,
            }
        })
        .collect();

    let next_value = points.first().map_or(0.0, |p| p.predicted_value);
    let safe_slope = if slope.is_finite() {
        (slope * 100.0).round() / 100.0
    } else {
        0.0
    };

    Ok(ForecastResult {
        target,
        granularity,
        has_sufficient_data: true,
        historical_points,
        slope: safe_slope,
        next_value,
        points,
    })
}

pub async fn get_dashboard_forecast(
    pool: &SqlitePool,
    target: ForecastTarget,
    granularity: RevenueGranularity,
) -> Result<ForecastResult, AppError> {
    let values: Vec<f64> = match target {
        ForecastTarget::Revenue => dashboard_repo::get_revenue_series(pool, granularity)
            .await?
            .into_iter()
            .map(|p| f64::from(p.amount_centavos))
            .collect(),
        ForecastTarget::Customers => dashboard_repo::get_customer_series(pool, granularity).await?,
    };

    compute_forecast(&values, target, granularity)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;

    #[test]
    fn forecast_handles_insufficient_data() {
        let empty =
            compute_forecast(&[], ForecastTarget::Revenue, RevenueGranularity::Daily).unwrap();
        assert!(!empty.has_sufficient_data);
        assert!(empty.points.is_empty());

        let one = compute_forecast(
            &[5000.0],
            ForecastTarget::Revenue,
            RevenueGranularity::Daily,
        )
        .unwrap();
        assert!(!one.has_sufficient_data);
        assert_eq!(one.historical_points, 1);
    }

    #[test]
    fn forecast_handles_flat_series_without_nan() {
        let res = compute_forecast(
            &[10000.0, 10000.0, 10000.0],
            ForecastTarget::Revenue,
            RevenueGranularity::Monthly,
        )
        .unwrap();
        assert!(res.has_sufficient_data);
        assert!(res.slope.is_finite());
        assert_eq!(res.slope, 0.0);
        assert_eq!(res.next_value, 10000.0);
        assert_eq!(res.points.len(), 6);
    }

    #[test]
    fn forecast_computes_positive_and_clamps_negative_trends() {
        let up = compute_forecast(
            &[100.0, 200.0, 300.0],
            ForecastTarget::Customers,
            RevenueGranularity::Yearly,
        )
        .unwrap();
        assert_eq!(up.slope, 100.0);
        assert_eq!(up.next_value, 400.0);
        assert_eq!(up.points.len(), 1);

        let down = compute_forecast(
            &[300.0, 100.0],
            ForecastTarget::Revenue,
            RevenueGranularity::Weekly,
        )
        .unwrap();
        assert_eq!(down.slope, -200.0);
        assert_eq!(down.next_value, 0.0);
        assert!(down.points.iter().all(|p| p.predicted_value >= 0.0));
    }

    #[tokio::test]
    async fn dashboard_summary_aggregates_kpis_series_and_top_services() {
        let pool = init_in_memory_pool().await.expect("pool init");

        let c1: i64 = sqlx::query_scalar(
            "INSERT INTO customers (first_name, last_name, phone_number) VALUES ('Ana', 'Reyes', '09170000001') RETURNING id",
        )
        .fetch_one(&pool)
        .await
        .expect("customer 1");

        let wash_id: i64 = sqlx::query_scalar("SELECT id FROM services WHERE code = 'WASH_ONLY'")
            .fetch_one(&pool)
            .await
            .expect("wash service");
        let full_id: i64 =
            sqlx::query_scalar("SELECT id FROM services WHERE code = 'FULL_SERVICE'")
                .fetch_one(&pool)
                .await
                .expect("full service");

        for _ in 0..2 {
            let order_id: i64 = sqlx::query_scalar(
                "INSERT INTO orders (customer_id, service_id, service_name_snapshot, service_price_centavos, delivery_type, payment_type, weight_grams, subtotal_centavos, total_centavos) \
                 VALUES (?1, ?2, 'Wash Only', 7000, 'PICKUP', 'CASH', 5000, 7000, 7000) RETURNING id",
            )
            .bind(c1)
            .bind(wash_id)
            .fetch_one(&pool)
            .await
            .expect("wash order");

            sqlx::query(
                "INSERT INTO transactions (order_id, customer_id, payment_method, amount_centavos, cost_centavos, discount_centavos) \
                 VALUES (?1, ?2, 'CASH', 7000, 2000, 500)",
            )
            .bind(order_id)
            .bind(c1)
            .execute(&pool)
            .await
            .expect("wash tx");
        }

        let order3: i64 = sqlx::query_scalar(
            "INSERT INTO orders (customer_id, service_id, service_name_snapshot, service_price_centavos, delivery_type, payment_type, weight_grams, subtotal_centavos, total_centavos) \
             VALUES (?1, ?2, 'Full Service', 17500, 'DELIVERY', 'GCASH', 6000, 17500, 17500) RETURNING id",
        )
        .bind(c1)
        .bind(full_id)
        .fetch_one(&pool)
        .await
        .expect("full order");

        sqlx::query(
            "INSERT INTO transactions (order_id, customer_id, payment_method, amount_centavos, cost_centavos, discount_centavos) \
             VALUES (?1, ?2, 'GCASH', 17500, 5000, 0)",
        )
        .bind(order3)
        .bind(c1)
        .execute(&pool)
        .await
        .expect("full tx");

        let summary = get_dashboard_summary(&pool, RevenueGranularity::Daily)
            .await
            .expect("summary");

        assert_eq!(summary.total_customers, 1);
        assert_eq!(summary.total_orders, 3);
        assert_eq!(summary.total_earnings_centavos, 31500);
        assert_eq!(summary.total_profit_centavos, 22500);
        assert_eq!(summary.total_discount_centavos, 1000);
        assert!(summary.low_stock_count > 0);
        assert_eq!(summary.top_services[0].service_name, "Wash Only");
        assert_eq!(summary.top_services[0].order_count, 2);
        assert_eq!(summary.top_services[1].service_name, "Full Service");
        assert_eq!(summary.revenue_series.len(), 30);
        assert_eq!(
            summary.revenue_series.last().unwrap().amount_centavos,
            31500
        );
        assert!(summary.revenue_series[..29]
            .iter()
            .all(|p| p.amount_centavos == 0 && p.order_count == 0));
    }

    #[tokio::test]
    async fn dashboard_series_zero_fills_gaps_across_granularities_and_customers() {
        let pool = init_in_memory_pool().await.expect("pool init");
        let wash_id: i64 = sqlx::query_scalar("SELECT id FROM services WHERE code = 'WASH_ONLY'")
            .fetch_one(&pool)
            .await
            .expect("wash service");

        // Seed 2 customers separated by 2 years (zero-gap year in between) and 1 today.
        let mut customer_ids = Vec::new();
        for (idx, date_modifier) in [
            "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of year', '-2 years', 'utc')",
            "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc')",
        ]
        .into_iter()
        .enumerate()
        {
            let phone = format!("0917000010{idx}");
            let cid: i64 = sqlx::query_scalar(sqlx::AssertSqlSafe(format!(
                "INSERT INTO customers (first_name, last_name, phone_number, created_at) \
                 VALUES ('Cust', 'Test', ?1, {date_modifier}) RETURNING id"
            )))
            .bind(phone)
            .fetch_one(&pool)
            .await
            .expect("seed customer");
            customer_ids.push(cid);
        }

        // Revenue at -2 years (10000) and today (30000): sparse 5-year series [0, 0, 10000, 0, 30000].
        for (cid, amount, date_modifier) in [
            (
                customer_ids[0],
                10000_i64,
                "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of year', '-2 years', 'utc')",
            ),
            (
                customer_ids[1],
                30000_i64,
                "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc')",
            ),
        ] {
            let oid: i64 = sqlx::query_scalar(sqlx::AssertSqlSafe(format!(
                "INSERT INTO orders (customer_id, service_id, service_name_snapshot, service_price_centavos, delivery_type, payment_type, weight_grams, subtotal_centavos, total_centavos, order_date) \
                 VALUES (?1, ?2, 'Wash Only', ?3, 'PICKUP', 'CASH', 5000, ?3, ?3, {date_modifier}) RETURNING id"
            )))
            .bind(cid)
            .bind(wash_id)
            .bind(amount)
            .fetch_one(&pool)
            .await
            .expect("seed order");

            sqlx::query(sqlx::AssertSqlSafe(format!(
                "INSERT INTO transactions (order_id, customer_id, payment_method, amount_centavos, transaction_date) \
                 VALUES (?1, ?2, 'CASH', ?3, {date_modifier})"
            )))
            .bind(oid)
            .bind(cid)
            .bind(amount)
            .execute(&pool)
            .await
            .expect("seed tx");
        }

        let daily = get_dashboard_summary(&pool, RevenueGranularity::Daily)
            .await
            .expect("daily summary");
        assert_eq!(daily.revenue_series.len(), 30);

        let weekly = get_dashboard_summary(&pool, RevenueGranularity::Weekly)
            .await
            .expect("weekly summary");
        assert!(
            (12..=13).contains(&weekly.revenue_series.len()),
            "expected 12..=13 weekly buckets, got {}",
            weekly.revenue_series.len()
        );

        let monthly = get_dashboard_summary(&pool, RevenueGranularity::Monthly)
            .await
            .expect("monthly summary");
        assert_eq!(monthly.revenue_series.len(), 12);

        let yearly = get_dashboard_summary(&pool, RevenueGranularity::Yearly)
            .await
            .expect("yearly summary");
        let amounts: Vec<i32> = yearly
            .revenue_series
            .iter()
            .map(|p| p.amount_centavos)
            .collect();
        assert_eq!(amounts, vec![0, 0, 10000, 0, 30000]);

        // OLS on [0, 0, 10000, 0, 30000] (x=1..5, mean_x=3, mean_y=8000):
        // slope = (-2*-8000 + -1*-8000 + 0 + 1*-8000 + 2*22000) / 10 = 60000 / 10 = 6000.0
        // next (x=6) = 8000 + 6000*3 = 26000.0
        let rev_forecast =
            get_dashboard_forecast(&pool, ForecastTarget::Revenue, RevenueGranularity::Yearly)
                .await
                .expect("yearly revenue forecast");
        assert_eq!(rev_forecast.historical_points, 5);
        assert_eq!(rev_forecast.slope, 6000.0);
        assert_eq!(rev_forecast.next_value, 26000.0);

        // Customers on [0, 0, 1, 0, 1] (mean_x=3, mean_y=0.4):
        // slope = (-2*-0.4 + -1*-0.4 + 0 + 1*-0.4 + 2*0.6) / 10 = 2.0 / 10 = 0.2
        // next (x=6) = 0.4 + 0.2*3 = 1.0
        let cust_forecast =
            get_dashboard_forecast(&pool, ForecastTarget::Customers, RevenueGranularity::Yearly)
                .await
                .expect("yearly customer forecast");
        assert_eq!(cust_forecast.historical_points, 5);
        assert_eq!(cust_forecast.slope, 0.2);
        assert_eq!(cust_forecast.next_value, 1.0);
    }
}
