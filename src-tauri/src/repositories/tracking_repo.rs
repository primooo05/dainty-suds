use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::orders::{DeliveryType, OrderStatus, TrackedOrderRow, TrackingHistoryRow};
use crate::repositories::checked_i32;

fn parse_status(raw: &str) -> Result<OrderStatus, AppError> {
    OrderStatus::from_db_str(raw)
        .ok_or_else(|| AppError::Internal(format!("Unknown order status: {raw}")))
}

pub async fn insert_tracking<'e, E>(
    executor: E,
    order_id: i64,
    status: OrderStatus,
    machine_no: Option<i64>,
) -> Result<(), AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    sqlx::query("INSERT INTO order_tracking (order_id, status, machine_no) VALUES (?1, ?2, ?3)")
        .bind(order_id)
        .bind(status.as_str())
        .bind(machine_no)
        .execute(executor)
        .await?;
    Ok(())
}

pub async fn insert_history<'e, E>(
    executor: E,
    order_id: i64,
    status: OrderStatus,
    remarks: Option<&str>,
    changed_by: Option<i64>,
) -> Result<(), AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    sqlx::query(
        "INSERT INTO order_tracking_history (order_id, status, remarks, changed_by) \
         VALUES (?1, ?2, ?3, ?4)",
    )
    .bind(order_id)
    .bind(status.as_str())
    .bind(remarks)
    .bind(changed_by)
    .execute(executor)
    .await?;
    Ok(())
}

pub async fn insert_notification<'e, E>(
    executor: E,
    order_id: i64,
    event_type: &str,
    message: &str,
) -> Result<(), AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    sqlx::query(
        "INSERT INTO order_notifications (order_id, event_type, message) VALUES (?1, ?2, ?3)",
    )
    .bind(order_id)
    .bind(event_type)
    .bind(message)
    .execute(executor)
    .await?;
    Ok(())
}

pub async fn find_status<'e, E>(executor: E, order_id: i64) -> Result<Option<OrderStatus>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let raw: Option<String> =
        sqlx::query_scalar("SELECT status FROM order_tracking WHERE order_id = ?1")
            .bind(order_id)
            .fetch_optional(executor)
            .await?;
    raw.as_deref().map(parse_status).transpose()
}

/// Compare-and-set status update. Returns `false` when the row is no longer in `expected`
/// (stale state / concurrent update), so callers never overwrite a newer transition.
pub async fn update_status<'e, E>(
    executor: E,
    order_id: i64,
    expected: OrderStatus,
    next: OrderStatus,
    remarks: Option<&str>,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE order_tracking \
         SET status = ?1, remarks = COALESCE(?2, remarks), \
             last_updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE order_id = ?3 AND status = ?4",
    )
    .bind(next.as_str())
    .bind(remarks)
    .bind(order_id)
    .bind(expected.as_str())
    .execute(executor)
    .await?;
    Ok(res.rows_affected() > 0)
}

const TRACKED_COLS: &str = "order_id, status, remarks, machine_no, service_name, \
     delivery_type, rush, total_centavos, order_date, last_updated_at, \
     customer_id, customer_name, customer_phone";

fn map_tracked(r: sqlx::sqlite::SqliteRow) -> Result<TrackedOrderRow, AppError> {
    let status = parse_status(&r.get::<String, _>("status"))?;
    let dt_raw: String = r.get("delivery_type");
    let delivery_type = DeliveryType::from_db_str(&dt_raw)
        .ok_or_else(|| AppError::Internal(format!("Unknown delivery type: {dt_raw}")))?;
    let machine_no = r
        .get::<Option<i64>, _>("machine_no")
        .map(|v| checked_i32(v, "machine_no"))
        .transpose()?;
    Ok(TrackedOrderRow {
        order_id: checked_i32(r.get("order_id"), "order_id")?,
        status,
        remarks: r.get("remarks"),
        machine_no,
        service_name: r.get("service_name"),
        delivery_type,
        rush: r.get::<i64, _>("rush") == 1,
        total_centavos: checked_i32(r.get("total_centavos"), "total_centavos")?,
        order_date: r.get("order_date"),
        last_updated_at: r.get("last_updated_at"),
        customer_id: checked_i32(r.get("customer_id"), "customer_id")?,
        customer_name: r.get("customer_name"),
        customer_phone: r.get("customer_phone"),
        allowed_next: status.next_allowed().to_vec(),
    })
}

/// Active (non-completed) orders oldest-first (rush prioritized), optionally followed by
/// recently completed orders in a single `UNION ALL` query.
pub async fn list_tracked_orders(
    pool: &SqlitePool,
    include_completed: bool,
    completed_limit: i64,
) -> Result<Vec<TrackedOrderRow>, AppError> {
    let rows = if include_completed {
        let sql = format!(
            "SELECT {TRACKED_COLS} FROM ( \
                 SELECT {TRACKED_COLS}, 0 AS grp, -rush AS s1, order_date AS s2 \
                 FROM v_order_tracking_full WHERE status != 'COMPLETED' \
                 UNION ALL \
                 SELECT {TRACKED_COLS}, 1 AS grp, 0 AS s1, last_updated_at AS s2 FROM ( \
                     SELECT {TRACKED_COLS} FROM v_order_tracking_full \
                     WHERE status = 'COMPLETED' \
                     ORDER BY last_updated_at DESC \
                     LIMIT ?1 \
                 ) \
             ) \
             ORDER BY grp ASC, s1 ASC, \
                      CASE WHEN grp = 0 THEN s2 END ASC, \
                      CASE WHEN grp = 1 THEN s2 END DESC"
        );
        sqlx::query(sqlx::AssertSqlSafe(sql))
            .bind(completed_limit)
            .fetch_all(pool)
            .await?
    } else {
        let sql = format!(
            "SELECT {TRACKED_COLS} FROM v_order_tracking_full \
             WHERE status != 'COMPLETED' \
             ORDER BY rush DESC, order_date ASC"
        );
        sqlx::query(sqlx::AssertSqlSafe(sql))
            .fetch_all(pool)
            .await?
    };
    rows.into_iter().map(map_tracked).collect()
}

pub async fn find_tracked_order<'e, E>(
    executor: E,
    order_id: i64,
) -> Result<Option<TrackedOrderRow>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let sql = format!("SELECT {TRACKED_COLS} FROM v_order_tracking_full WHERE order_id = ?1");
    let row = sqlx::query(sqlx::AssertSqlSafe(sql))
        .bind(order_id)
        .fetch_optional(executor)
        .await?;
    row.map(map_tracked).transpose()
}

pub async fn list_history(
    pool: &SqlitePool,
    order_id: i64,
) -> Result<Vec<TrackingHistoryRow>, AppError> {
    let rows = sqlx::query(
        "SELECT h.id, h.order_id, h.status, h.remarks, h.changed_by, \
                TRIM(COALESCE(u.first_name, '') || ' ' || COALESCE(u.last_name, '')) AS changed_by_name, \
                h.changed_at \
         FROM order_tracking_history h \
         LEFT JOIN users u ON u.id = h.changed_by \
         WHERE h.order_id = ?1 \
         ORDER BY h.id ASC",
    )
    .bind(order_id)
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            let name: Option<String> = r.get("changed_by_name");
            let changed_by = r
                .get::<Option<i64>, _>("changed_by")
                .map(|v| checked_i32(v, "changed_by"))
                .transpose()?;
            Ok(TrackingHistoryRow {
                id: checked_i32(r.get("id"), "history_id")?,
                order_id: checked_i32(r.get("order_id"), "order_id")?,
                status: parse_status(&r.get::<String, _>("status"))?,
                remarks: r.get("remarks"),
                changed_by,
                changed_by_name: name.filter(|s| !s.trim().is_empty()),
                changed_at: r.get("changed_at"),
            })
        })
        .collect()
}
