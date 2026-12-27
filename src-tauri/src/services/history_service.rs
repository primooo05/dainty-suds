use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::analytics::{
    AuditLogFilter, HistorySummary, PageResponse, SmsLogFilter, SmsLogRow, SmsStats,
    TransactionFilter, TransactionHistoryRow, TransactionStats,
};
use crate::models::auth::AuditLogRow;
use crate::repositories::{audit_log_repo, checked_i32, sms_log_repo, transaction_repo};
use crate::services::validation::clean_optional;

const MAX_PAGE_SIZE: i32 = 100;

fn clamp_pagination(page: i32, page_size: i32) -> (i32, i32, i64) {
    let safe_page = page.max(1);
    let safe_size = page_size.clamp(1, MAX_PAGE_SIZE);
    let offset = i64::from(safe_page - 1) * i64::from(safe_size);
    (safe_page, safe_size, offset)
}

fn build_page<T>(
    items: Vec<T>,
    page: i32,
    page_size: i32,
    total_items: i64,
) -> Result<PageResponse<T>, AppError> {
    let total = checked_i32(total_items, "total_items")?;
    let total_pages = if total == 0 {
        1
    } else {
        (total + page_size - 1) / page_size
    };
    Ok(PageResponse {
        items,
        page,
        page_size,
        total_items: total,
        total_pages,
    })
}

fn is_leap_year(year: u32) -> bool {
    (year.is_multiple_of(4) && !year.is_multiple_of(100)) || year.is_multiple_of(400)
}

fn days_in_month(year: u32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if is_leap_year(year) => 29,
        2 => 28,
        _ => 0,
    }
}

fn normalize_iso_date(field: &str, raw: Option<String>) -> Result<Option<String>, AppError> {
    let Some(value) = clean_optional(raw.as_deref()) else {
        return Ok(None);
    };
    let bytes = value.as_bytes();
    let valid_shape = bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(i, b)| i == 4 || i == 7 || b.is_ascii_digit());
    if !valid_shape {
        return Err(AppError::Validation {
            field: field.to_string(),
            message: "Date must use YYYY-MM-DD format.".to_string(),
        });
    }
    let year: u32 = value[0..4].parse().unwrap_or(0);
    let month: u32 = value[5..7].parse().unwrap_or(0);
    let day: u32 = value[8..10].parse().unwrap_or(0);
    let max_day = days_in_month(year, month);
    if year == 0 || max_day == 0 || !(1..=max_day).contains(&day) {
        return Err(AppError::Validation {
            field: field.to_string(),
            message: "Please enter a valid calendar date.".to_string(),
        });
    }
    Ok(Some(value))
}

fn validate_date_range(
    date_from: &Option<String>,
    date_to: &Option<String>,
) -> Result<(), AppError> {
    if let (Some(from), Some(to)) = (date_from, date_to) {
        if from > to {
            return Err(AppError::Validation {
                field: "date_range".to_string(),
                message: "Start date must be on or before end date.".to_string(),
            });
        }
    }
    Ok(())
}

fn normalize_transaction_filter(filter: TransactionFilter) -> Result<TransactionFilter, AppError> {
    let date_from = normalize_iso_date("date_from", filter.date_from)?;
    let date_to = normalize_iso_date("date_to", filter.date_to)?;
    validate_date_range(&date_from, &date_to)?;
    Ok(TransactionFilter {
        search: clean_optional(filter.search.as_deref()),
        payment_method: clean_optional(filter.payment_method.as_deref()),
        status: clean_optional(filter.status.as_deref()),
        date_from,
        date_to,
    })
}

fn normalize_audit_filter(filter: AuditLogFilter) -> Result<AuditLogFilter, AppError> {
    let date_from = normalize_iso_date("date_from", filter.date_from)?;
    let date_to = normalize_iso_date("date_to", filter.date_to)?;
    validate_date_range(&date_from, &date_to)?;
    Ok(AuditLogFilter {
        search: clean_optional(filter.search.as_deref()),
        category: clean_optional(filter.category.as_deref()),
        action: clean_optional(filter.action.as_deref()),
        actor_role: clean_optional(filter.actor_role.as_deref()),
        date_from,
        date_to,
    })
}

fn normalize_sms_filter(filter: SmsLogFilter) -> Result<SmsLogFilter, AppError> {
    let date_from = normalize_iso_date("date_from", filter.date_from)?;
    let date_to = normalize_iso_date("date_to", filter.date_to)?;
    validate_date_range(&date_from, &date_to)?;
    Ok(SmsLogFilter {
        search: clean_optional(filter.search.as_deref()),
        status: clean_optional(filter.status.as_deref()),
        sms_type: clean_optional(filter.sms_type.as_deref()),
        date_from,
        date_to,
    })
}

pub async fn get_history_summary(pool: &SqlitePool) -> Result<HistorySummary, AppError> {
    let (today_activities, total_activities) = audit_log_repo::count_summary(pool).await?;
    let (today_transactions, total_transactions) = transaction_repo::count_summary(pool).await?;
    let (today_sms_sent, total_sms) = sms_log_repo::count_summary(pool).await?;

    Ok(HistorySummary {
        today_activities: checked_i32(today_activities, "today_activities")?,
        today_transactions: checked_i32(today_transactions, "today_transactions")?,
        today_sms_sent: checked_i32(today_sms_sent, "today_sms_sent")?,
        total_activities: checked_i32(total_activities, "total_activities")?,
        total_transactions: checked_i32(total_transactions, "total_transactions")?,
        total_sms: checked_i32(total_sms, "total_sms")?,
    })
}

pub async fn list_transactions(
    pool: &SqlitePool,
    filter: TransactionFilter,
    page: i32,
    page_size: i32,
) -> Result<PageResponse<TransactionHistoryRow>, AppError> {
    let normalized = normalize_transaction_filter(filter)?;
    let (safe_page, safe_size, offset) = clamp_pagination(page, page_size);
    let (items, total) =
        transaction_repo::list_transactions(pool, &normalized, i64::from(safe_size), offset)
            .await?;
    build_page(items, safe_page, safe_size, total)
}

pub async fn get_transaction_stats(
    pool: &SqlitePool,
    filter: TransactionFilter,
) -> Result<TransactionStats, AppError> {
    let normalized = normalize_transaction_filter(filter)?;
    transaction_repo::get_transaction_stats(pool, &normalized).await
}

pub async fn list_audit_logs(
    pool: &SqlitePool,
    filter: AuditLogFilter,
    page: i32,
    page_size: i32,
) -> Result<PageResponse<AuditLogRow>, AppError> {
    let normalized = normalize_audit_filter(filter)?;
    let (safe_page, safe_size, offset) = clamp_pagination(page, page_size);
    let (items, total) =
        audit_log_repo::list_audit_logs(pool, &normalized, i64::from(safe_size), offset).await?;
    build_page(items, safe_page, safe_size, total)
}

pub async fn list_sms_logs(
    pool: &SqlitePool,
    filter: SmsLogFilter,
    page: i32,
    page_size: i32,
) -> Result<PageResponse<SmsLogRow>, AppError> {
    let normalized = normalize_sms_filter(filter)?;
    let (safe_page, safe_size, offset) = clamp_pagination(page, page_size);
    let (items, total) =
        sms_log_repo::list_sms_logs(pool, &normalized, i64::from(safe_size), offset).await?;
    build_page(items, safe_page, safe_size, total)
}

pub async fn get_sms_stats(pool: &SqlitePool, filter: SmsLogFilter) -> Result<SmsStats, AppError> {
    let normalized = normalize_sms_filter(filter)?;
    sms_log_repo::get_sms_stats(pool, &normalized).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::repositories::audit_log_repo::{insert_audit_log, NewAuditLog};

    #[test]
    fn pagination_clamps_page_and_size() {
        assert_eq!(clamp_pagination(0, 0), (1, 1, 0));
        assert_eq!(clamp_pagination(-5, 500), (1, 100, 0));
        assert_eq!(clamp_pagination(3, 15), (3, 15, 30));
    }

    #[test]
    fn date_validation_rejects_bad_format_and_inverted_range() {
        assert!(normalize_iso_date("date_from", Some("2026-13-01".to_string())).is_err());
        assert!(normalize_iso_date("date_from", Some("12/27/2026".to_string())).is_err());
        assert!(normalize_iso_date("date_from", Some("2026-02-31".to_string())).is_err());
        assert!(normalize_iso_date("date_from", Some("2026-02-29".to_string())).is_err());
        assert!(normalize_iso_date("date_from", Some("2026-04-31".to_string())).is_err());
        assert_eq!(
            normalize_iso_date("date_from", Some("2024-02-29".to_string())).unwrap(),
            Some("2024-02-29".to_string())
        );
        let ok = normalize_transaction_filter(TransactionFilter {
            date_from: Some("2026-12-28".to_string()),
            date_to: Some("2026-12-27".to_string()),
            ..Default::default()
        });
        assert!(ok.is_err());
    }

    #[tokio::test]
    async fn history_date_boundaries_and_like_escaping_work() {
        let pool = init_in_memory_pool().await.expect("pool init");

        // Seed audit logs with literal `%` and `_` and distinct UTC timestamps.
        for (actor, details, ts) in [
            ("Admin_1", "100% match", "2026-06-15T12:00:00.000Z"),
            ("AdminX1", "Plain text", "2026-06-16T12:00:00.000Z"),
        ] {
            sqlx::query(
                "INSERT INTO audit_logs (actor_name, actor_role, category, action, details, created_at) \
                 VALUES (?1, 'ADMIN', 'SETTINGS', 'UPDATED', ?2, ?3)",
            )
            .bind(actor)
            .bind(details)
            .bind(ts)
            .execute(&pool)
            .await
            .expect("seed audit");
        }

        let by_percent = list_audit_logs(
            &pool,
            AuditLogFilter {
                search: Some("%".to_string()),
                ..Default::default()
            },
            1,
            10,
        )
        .await
        .expect("percent search");
        assert_eq!(by_percent.total_items, 1);
        assert_eq!(by_percent.items[0].actor_name, "Admin_1");

        let by_underscore = list_audit_logs(
            &pool,
            AuditLogFilter {
                search: Some("Admin_1".to_string()),
                ..Default::default()
            },
            1,
            10,
        )
        .await
        .expect("underscore search");
        assert_eq!(by_underscore.total_items, 1);
        assert_eq!(by_underscore.items[0].actor_name, "Admin_1");

        // Date range inclusive on both ends: 2026-06-15 only.
        let one_day = list_audit_logs(
            &pool,
            AuditLogFilter {
                date_from: Some("2026-06-15".to_string()),
                date_to: Some("2026-06-15".to_string()),
                ..Default::default()
            },
            1,
            10,
        )
        .await
        .expect("one day filter");
        assert_eq!(one_day.total_items, 1);
        assert_eq!(one_day.items[0].actor_name, "Admin_1");
    }

    #[tokio::test]
    async fn history_pagination_filters_and_stats_work_end_to_end() {
        let pool = init_in_memory_pool().await.expect("pool init");

        // Audit logs
        insert_audit_log(
            &pool,
            NewAuditLog {
                actor_user_id: None,
                actor_name: "Admin One",
                actor_role: "ADMIN",
                category: "AUTH",
                action: "LOGIN_SUCCESS",
                target_entity: Some("users"),
                target_id: Some(1),
                details: Some("Signed in"),
            },
        )
        .await
        .expect("audit 1");
        insert_audit_log(
            &pool,
            NewAuditLog {
                actor_user_id: None,
                actor_name: "Cashier Two",
                actor_role: "CASHIER",
                category: "ORDER",
                action: "ORDER_CREATED",
                target_entity: Some("orders"),
                target_id: Some(1),
                details: Some("Created order #1"),
            },
        )
        .await
        .expect("audit 2");

        let audit_page = list_audit_logs(
            &pool,
            AuditLogFilter {
                actor_role: Some("CASHIER".to_string()),
                category: Some("ORDER".to_string()),
                ..Default::default()
            },
            1,
            10,
        )
        .await
        .expect("audit page");
        assert_eq!(audit_page.total_items, 1);
        assert_eq!(audit_page.total_pages, 1);
        assert_eq!(audit_page.items[0].action, "ORDER_CREATED");

        // Transactions + orders
        let c_id: i64 = sqlx::query_scalar(
            "INSERT INTO customers (first_name, last_name, phone_number) VALUES ('Ben', 'Cruz', '09171111111') RETURNING id",
        )
        .fetch_one(&pool)
        .await
        .expect("customer");
        let s_id: i64 = sqlx::query_scalar("SELECT id FROM services WHERE code = 'WASH_ONLY'")
            .fetch_one(&pool)
            .await
            .expect("service");

        for (i, (method, status)) in [("CASH", "COMPLETED"), ("GCASH", "RECEIVED")]
            .into_iter()
            .enumerate()
        {
            let oid: i64 = sqlx::query_scalar(
                "INSERT INTO orders (customer_id, service_id, service_name_snapshot, service_price_centavos, delivery_type, payment_type, weight_grams, subtotal_centavos, total_centavos) \
                 VALUES (?1, ?2, 'Wash Only', 7000, 'PICKUP', ?3, 5000, 7000, 7000) RETURNING id",
            )
            .bind(c_id)
            .bind(s_id)
            .bind(method)
            .fetch_one(&pool)
            .await
            .expect("order");
            sqlx::query("INSERT INTO order_tracking (order_id, status) VALUES (?1, ?2)")
                .bind(oid)
                .bind(status)
                .execute(&pool)
                .await
                .expect("tracking");
            sqlx::query(
                "INSERT INTO transactions (order_id, customer_id, payment_method, amount_centavos) \
                 VALUES (?1, ?2, ?3, ?4)",
            )
            .bind(oid)
            .bind(c_id)
            .bind(method)
            .bind(7000 + (i as i64 * 3000))
            .execute(&pool)
            .await
            .expect("tx");
        }

        let tx_page = list_transactions(&pool, TransactionFilter::default(), 1, 1)
            .await
            .expect("tx page");
        assert_eq!(tx_page.total_items, 2);
        assert_eq!(tx_page.total_pages, 2);
        assert_eq!(tx_page.items.len(), 1);

        let tx_stats = get_transaction_stats(
            &pool,
            TransactionFilter {
                payment_method: Some("GCASH".to_string()),
                ..Default::default()
            },
        )
        .await
        .expect("tx stats");
        assert_eq!(tx_stats.total_count, 1);
        assert_eq!(tx_stats.total_revenue_centavos, 10000);
        assert_eq!(tx_stats.pending_count, 1);

        // SMS logs + stats
        sqlx::query(
            "INSERT INTO sms_logs (phone_number, message, sms_type, status) VALUES \
             ('09171111111', 'Ready!', 'READY_FOR_PICKUP', 'SENT'), \
             ('09171111111', 'Retry', 'READY_FOR_PICKUP', 'FAILED')",
        )
        .execute(&pool)
        .await
        .expect("sms");

        let sms_stats = get_sms_stats(&pool, SmsLogFilter::default())
            .await
            .expect("sms stats");
        assert_eq!(sms_stats.total_count, 2);
        assert_eq!(sms_stats.sent_count, 1);
        assert_eq!(sms_stats.failed_count, 1);
        assert_eq!(sms_stats.unique_recipients, 1);
        assert!((sms_stats.success_rate - 50.0).abs() < 0.01);

        let summary = get_history_summary(&pool).await.expect("summary");
        assert_eq!(summary.total_activities, 2);
        assert_eq!(summary.today_activities, 2);
        assert_eq!(summary.total_transactions, 2);
        assert_eq!(summary.today_transactions, 2);
        assert_eq!(summary.total_sms, 2);
        assert_eq!(summary.today_sms_sent, 1);
    }
}
