use sqlx::{QueryBuilder, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::analytics::{TransactionFilter, TransactionHistoryRow, TransactionStats};
use crate::repositories::{checked_i32, escape_like_pattern, push_date_bounds};

fn push_filters(qb: &mut QueryBuilder<Sqlite>, filter: &TransactionFilter) {
    if let Some(search) = filter.search.as_deref() {
        let pattern = escape_like_pattern(search);
        qb.push(" AND (")
            .push("CAST(t.order_id AS TEXT) LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("TRIM(c.first_name || ' ' || c.last_name) LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("o.service_name_snapshot LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("COALESCE(o.reference_number, '') LIKE ")
            .push_bind(pattern)
            .push(" ESCAPE '\\')");
    }
    if let Some(payment) = filter.payment_method.as_deref() {
        qb.push(" AND t.payment_method = ")
            .push_bind(payment.to_string());
    }
    if let Some(status) = filter.status.as_deref() {
        qb.push(" AND ot.status = ").push_bind(status.to_string());
    }
    push_date_bounds(
        qb,
        "t.transaction_date",
        filter.date_from.clone(),
        filter.date_to.clone(),
    );
}

const DATA_FROM_CLAUSE: &str = " FROM transactions t \
     INNER JOIN orders o ON o.id = t.order_id \
     INNER JOIN customers c ON c.id = t.customer_id \
     LEFT JOIN order_tracking ot ON ot.order_id = t.order_id \
     WHERE 1 = 1";

fn push_minimal_from(
    qb: &mut QueryBuilder<Sqlite>,
    need_search_joins: bool,
    need_tracking_join: bool,
) {
    qb.push(" FROM transactions t");
    if need_search_joins {
        qb.push(" INNER JOIN orders o ON o.id = t.order_id")
            .push(" INNER JOIN customers c ON c.id = t.customer_id");
    }
    if need_tracking_join {
        qb.push(" LEFT JOIN order_tracking ot ON ot.order_id = t.order_id");
    }
    qb.push(" WHERE 1 = 1");
}

pub async fn list_transactions(
    pool: &SqlitePool,
    filter: &TransactionFilter,
    limit: i64,
    offset: i64,
) -> Result<(Vec<TransactionHistoryRow>, i64), AppError> {
    let mut count_qb = QueryBuilder::<Sqlite>::new("SELECT COUNT(*)");
    push_minimal_from(
        &mut count_qb,
        filter.search.is_some(),
        filter.status.is_some(),
    );
    push_filters(&mut count_qb, filter);
    let total: i64 = count_qb.build_query_scalar().fetch_one(pool).await?;

    let mut data_qb = QueryBuilder::<Sqlite>::new(
        "SELECT t.id, t.order_id, \
                TRIM(c.first_name || ' ' || c.last_name) AS customer_name, \
                o.service_name_snapshot AS service_name, \
                t.amount_centavos, \
                t.payment_method, \
                COALESCE(ot.status, 'RECEIVED') AS order_status, \
                t.transaction_date",
    );
    data_qb.push(DATA_FROM_CLAUSE);
    push_filters(&mut data_qb, filter);
    data_qb
        .push(" ORDER BY t.transaction_date DESC, t.id DESC LIMIT ")
        .push_bind(limit)
        .push(" OFFSET ")
        .push_bind(offset);

    let rows = data_qb.build().fetch_all(pool).await?;
    let items = rows
        .into_iter()
        .map(|r| {
            Ok(TransactionHistoryRow {
                id: checked_i32(r.get("id"), "transaction_id")?,
                order_id: checked_i32(r.get("order_id"), "order_id")?,
                customer_name: r.get("customer_name"),
                service_name: r.get("service_name"),
                amount_centavos: checked_i32(r.get("amount_centavos"), "amount_centavos")?,
                payment_method: r.get("payment_method"),
                order_status: r.get("order_status"),
                transaction_date: r.get("transaction_date"),
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    Ok((items, total))
}

pub async fn get_transaction_stats(
    pool: &SqlitePool,
    filter: &TransactionFilter,
) -> Result<TransactionStats, AppError> {
    let mut qb = QueryBuilder::<Sqlite>::new(
        "SELECT COUNT(*) AS total_count, \
                COALESCE(SUM(t.amount_centavos), 0) AS total_revenue_centavos, \
                COALESCE(SUM(CASE WHEN ot.status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed_count, \
                COALESCE(SUM(CASE WHEN COALESCE(ot.status, 'RECEIVED') != 'COMPLETED' THEN 1 ELSE 0 END), 0) AS pending_count",
    );
    push_minimal_from(&mut qb, filter.search.is_some(), true);
    push_filters(&mut qb, filter);

    let row = qb.build().fetch_one(pool).await?;
    Ok(TransactionStats {
        total_count: checked_i32(row.get("total_count"), "total_count")?,
        total_revenue_centavos: checked_i32(
            row.get("total_revenue_centavos"),
            "total_revenue_centavos",
        )?,
        completed_count: checked_i32(row.get("completed_count"), "completed_count")?,
        pending_count: checked_i32(row.get("pending_count"), "pending_count")?,
    })
}

pub async fn count_summary(pool: &SqlitePool) -> Result<(i64, i64), AppError> {
    let row = sqlx::query(
        "SELECT \
            (SELECT COUNT(*) FROM transactions \
             WHERE transaction_date >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc') \
               AND transaction_date < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc')) AS today_count, \
            (SELECT COUNT(*) FROM transactions) AS total_count",
    )
    .fetch_one(pool)
    .await?;

    Ok((row.get("today_count"), row.get("total_count")))
}
