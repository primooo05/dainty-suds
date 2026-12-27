use sqlx::{QueryBuilder, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::analytics::{SmsLogFilter, SmsLogRow, SmsStats};
use crate::repositories::{checked_i32, escape_like_pattern, push_date_bounds};

fn push_filters(qb: &mut QueryBuilder<Sqlite>, filter: &SmsLogFilter) {
    if let Some(search) = filter.search.as_deref() {
        let pattern = escape_like_pattern(search);
        qb.push(" AND (")
            .push("COALESCE(CAST(s.order_id AS TEXT), '') LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("s.phone_number LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("s.message LIKE ")
            .push_bind(pattern.clone())
            .push(" ESCAPE '\\' OR ")
            .push("TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')) LIKE ")
            .push_bind(pattern)
            .push(" ESCAPE '\\')");
    }
    if let Some(status) = filter.status.as_deref() {
        qb.push(" AND s.status = ").push_bind(status.to_string());
    }
    if let Some(sms_type) = filter.sms_type.as_deref() {
        qb.push(" AND s.sms_type = ")
            .push_bind(sms_type.to_string());
    }
    push_date_bounds(
        qb,
        "s.sent_at",
        filter.date_from.clone(),
        filter.date_to.clone(),
    );
}

const FROM_CLAUSE: &str = " FROM sms_logs s \
     LEFT JOIN orders o ON o.id = s.order_id \
     LEFT JOIN customers c ON c.id = o.customer_id \
     WHERE 1 = 1";

pub async fn list_sms_logs(
    pool: &SqlitePool,
    filter: &SmsLogFilter,
    limit: i64,
    offset: i64,
) -> Result<(Vec<SmsLogRow>, i64), AppError> {
    let mut count_qb = QueryBuilder::<Sqlite>::new("SELECT COUNT(*)");
    count_qb.push(FROM_CLAUSE);
    push_filters(&mut count_qb, filter);
    let total: i64 = count_qb.build_query_scalar().fetch_one(pool).await?;

    let mut data_qb = QueryBuilder::<Sqlite>::new(
        "SELECT s.id, s.order_id, \
                TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')) AS recipient_name, \
                s.phone_number, s.message, s.sms_type, s.provider, s.status, \
                s.error_message, s.sent_at, s.delivered_at",
    );
    data_qb.push(FROM_CLAUSE);
    push_filters(&mut data_qb, filter);
    data_qb
        .push(" ORDER BY s.sent_at DESC, s.id DESC LIMIT ")
        .push_bind(limit)
        .push(" OFFSET ")
        .push_bind(offset);

    let rows = data_qb.build().fetch_all(pool).await?;
    let items = rows
        .into_iter()
        .map(|r| {
            let recipient: Option<String> = r.get("recipient_name");
            Ok(SmsLogRow {
                id: checked_i32(r.get("id"), "sms_log_id")?,
                order_id: r
                    .get::<Option<i64>, _>("order_id")
                    .map(|v| checked_i32(v, "order_id"))
                    .transpose()?,
                recipient_name: recipient.filter(|s| !s.trim().is_empty()),
                phone_number: r.get("phone_number"),
                message: r.get("message"),
                sms_type: r.get("sms_type"),
                provider: r.get("provider"),
                status: r.get("status"),
                error_message: r.get("error_message"),
                sent_at: r.get("sent_at"),
                delivered_at: r.get("delivered_at"),
            })
        })
        .collect::<Result<Vec<_>, AppError>>()?;

    Ok((items, total))
}

pub async fn get_sms_stats(pool: &SqlitePool, filter: &SmsLogFilter) -> Result<SmsStats, AppError> {
    let mut qb = QueryBuilder::<Sqlite>::new(
        "SELECT COUNT(*) AS total_count, \
                COALESCE(SUM(CASE WHEN s.status = 'SENT' THEN 1 ELSE 0 END), 0) AS sent_count, \
                COALESCE(SUM(CASE WHEN s.status = 'FAILED' THEN 1 ELSE 0 END), 0) AS failed_count, \
                COUNT(DISTINCT s.phone_number) AS unique_recipients",
    );
    qb.push(FROM_CLAUSE);
    push_filters(&mut qb, filter);

    let row = qb.build().fetch_one(pool).await?;
    let total: i64 = row.get("total_count");
    let sent: i64 = row.get("sent_count");
    let failed: i64 = row.get("failed_count");
    let unique_recipients: i64 = row.get("unique_recipients");
    let success_rate = if total > 0 {
        (sent as f64 / total as f64) * 100.0
    } else {
        0.0
    };

    Ok(SmsStats {
        total_count: checked_i32(total, "total_count")?,
        sent_count: checked_i32(sent, "sent_count")?,
        failed_count: checked_i32(failed, "failed_count")?,
        unique_recipients: checked_i32(unique_recipients, "unique_recipients")?,
        success_rate,
    })
}

pub struct NewSmsLog<'a> {
    pub order_id: Option<i64>,
    pub reference_id: &'a str,
    pub phone_number: &'a str,
    pub message: &'a str,
    pub sms_type: &'a str,
    pub provider: &'a str,
    pub status: &'a str,
    pub error_message: Option<&'a str>,
    pub sent_by: Option<i64>,
}

pub async fn insert_sms_log(pool: &SqlitePool, entry: NewSmsLog<'_>) -> Result<i64, AppError> {
    let id = sqlx::query_scalar::<_, i64>(
        "INSERT INTO sms_logs \
            (order_id, reference_id, phone_number, message, sms_type, provider, \
             status, error_message, sent_by, delivered_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, \
                 CASE WHEN ?7 = 'SENT' THEN strftime('%Y-%m-%dT%H:%M:%fZ', 'now') ELSE NULL END) \
         RETURNING id",
    )
    .bind(entry.order_id)
    .bind(entry.reference_id)
    .bind(entry.phone_number)
    .bind(entry.message)
    .bind(entry.sms_type)
    .bind(entry.provider)
    .bind(entry.status)
    .bind(entry.error_message)
    .bind(entry.sent_by)
    .fetch_one(pool)
    .await?;

    Ok(id)
}

pub async fn count_summary(pool: &SqlitePool) -> Result<(i64, i64), AppError> {
    let row = sqlx::query(
        "SELECT \
            (SELECT COUNT(*) FROM sms_logs \
             WHERE status = 'SENT' \
               AND sent_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc') \
               AND sent_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc')) AS today_sent, \
            (SELECT COUNT(*) FROM sms_logs) AS total_count",
    )
    .fetch_one(pool)
    .await?;

    Ok((row.get("today_sent"), row.get("total_count")))
}
