use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::master_data::{CustomerRow, CustomerStatus, CustomerSummary, LoyaltyLedgerRow};
use crate::repositories::checked_i32;

fn map_customer(r: sqlx::sqlite::SqliteRow) -> Result<CustomerRow, AppError> {
    let status_raw: String = r.get("status");
    let status = CustomerStatus::from_db_str(&status_raw)
        .ok_or_else(|| AppError::Internal(format!("Unknown customer status: {status_raw}")))?;

    Ok(CustomerRow {
        id: checked_i32(r.get("id"), "customer_id")?,
        first_name: r.get("first_name"),
        last_name: r.get("last_name"),
        middle_name: r.get("middle_name"),
        phone_number: r.get("phone_number"),
        address: r.get("address"),
        email: r.get("email"),
        loyalty_points: checked_i32(r.get("loyalty_points"), "loyalty_points")?,
        status,
        created_at: r.get("created_at"),
        updated_at: r.get("updated_at"),
    })
}

const CUSTOMER_SELECT: &str = "SELECT id, first_name, last_name, middle_name, phone_number, \
     address, email, loyalty_points, status, created_at, updated_at FROM customers";

pub async fn list_customers(pool: &SqlitePool) -> Result<Vec<CustomerRow>, AppError> {
    let sql = format!("{CUSTOMER_SELECT} ORDER BY last_name ASC, first_name ASC");
    let rows = sqlx::query(sqlx::AssertSqlSafe(sql))
        .fetch_all(pool)
        .await?;
    rows.into_iter().map(map_customer).collect()
}

pub async fn find_customer_by_id<'e, E>(
    executor: E,
    id: i64,
) -> Result<Option<CustomerRow>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let sql = format!("{CUSTOMER_SELECT} WHERE id = ?1");
    let row = sqlx::query(sqlx::AssertSqlSafe(sql))
        .bind(id)
        .fetch_optional(executor)
        .await?;
    row.map(map_customer).transpose()
}

pub async fn find_customer_by_phone<'e, E>(
    executor: E,
    phone_number: &str,
) -> Result<Option<CustomerRow>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let sql = format!("{CUSTOMER_SELECT} WHERE phone_number = ?1");
    let row = sqlx::query(sqlx::AssertSqlSafe(sql))
        .bind(phone_number)
        .fetch_optional(executor)
        .await?;
    row.map(map_customer).transpose()
}

pub async fn get_customer_summary(pool: &SqlitePool) -> Result<CustomerSummary, AppError> {
    let row = sqlx::query(
        "SELECT \
            (SELECT COUNT(*) FROM customers) AS total_customers, \
            (SELECT COUNT(*) FROM customers WHERE status = 'ACTIVE') AS active_customers, \
            (SELECT COUNT(*) FROM customers \
             WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of month', 'utc') \
               AND created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of month', '+1 month', 'utc')) AS new_this_month",
    )
    .fetch_one(pool)
    .await?;

    Ok(CustomerSummary {
        total_customers: checked_i32(row.get("total_customers"), "total_customers")?,
        active_customers: checked_i32(row.get("active_customers"), "active_customers")?,
        new_this_month: checked_i32(row.get("new_this_month"), "new_this_month")?,
    })
}

pub async fn insert_customer<'e, E>(
    executor: E,
    first_name: &str,
    last_name: &str,
    middle_name: Option<&str>,
    phone_number: &str,
    address: Option<&str>,
    email: Option<&str>,
) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO customers (first_name, last_name, middle_name, phone_number, address, email) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6) \
         RETURNING id",
    )
    .bind(first_name)
    .bind(last_name)
    .bind(middle_name)
    .bind(phone_number)
    .bind(address)
    .bind(email)
    .fetch_one(executor)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!("Phone number '{phone_number}' is already registered."),
        },
        _ => AppError::Database(err),
    })?;

    Ok(id)
}

#[allow(clippy::too_many_arguments)]
pub async fn update_customer<'e, E>(
    executor: E,
    id: i64,
    first_name: &str,
    last_name: &str,
    middle_name: Option<&str>,
    phone_number: &str,
    address: Option<&str>,
    email: Option<&str>,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE customers \
         SET first_name = ?1, last_name = ?2, middle_name = ?3, phone_number = ?4, \
             address = ?5, email = ?6, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?7",
    )
    .bind(first_name)
    .bind(last_name)
    .bind(middle_name)
    .bind(phone_number)
    .bind(address)
    .bind(email)
    .bind(id)
    .execute(executor)
    .await
    .map_err(|err| match &err {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => AppError::Conflict {
            message: format!("Phone number '{phone_number}' is already registered."),
        },
        _ => AppError::Database(err),
    })?;

    Ok(res.rows_affected() > 0)
}

pub async fn set_customer_status<'e, E>(
    executor: E,
    id: i64,
    status: CustomerStatus,
) -> Result<bool, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let res = sqlx::query(
        "UPDATE customers \
         SET status = ?1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?2",
    )
    .bind(status.as_str())
    .bind(id)
    .execute(executor)
    .await?;

    Ok(res.rows_affected() > 0)
}

/// Atomically adjusts customer loyalty balance only if resulting points remain `>= 0`.
/// Returns `Some(new_balance)` on success, or `None` if customer missing or insufficient balance.
pub async fn atomic_adjust_loyalty<'e, E>(
    executor: E,
    customer_id: i64,
    delta_points: i64,
) -> Result<Option<i64>, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let new_balance: Option<i64> = sqlx::query_scalar(
        "UPDATE customers \
         SET loyalty_points = loyalty_points + ?1, \
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') \
         WHERE id = ?2 AND loyalty_points + ?1 >= 0 \
         RETURNING loyalty_points",
    )
    .bind(delta_points)
    .bind(customer_id)
    .fetch_optional(executor)
    .await?;

    Ok(new_balance)
}

pub async fn insert_loyalty_ledger<'e, E>(
    executor: E,
    customer_id: i64,
    order_id: Option<i64>,
    points_earned: i64,
    points_used: i64,
    notes: Option<&str>,
) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO loyalty_ledger (customer_id, order_id, points_earned, points_used, notes) \
         VALUES (?1, ?2, ?3, ?4, ?5) \
         RETURNING id",
    )
    .bind(customer_id)
    .bind(order_id)
    .bind(points_earned)
    .bind(points_used)
    .bind(notes)
    .fetch_one(executor)
    .await?;

    Ok(id)
}

pub async fn list_loyalty_ledger(
    pool: &SqlitePool,
    customer_id: i64,
    limit: i64,
) -> Result<Vec<LoyaltyLedgerRow>, AppError> {
    let rows = sqlx::query(
        "SELECT id, customer_id, order_id, points_earned, points_used, notes, created_at \
         FROM loyalty_ledger \
         WHERE customer_id = ?1 \
         ORDER BY id DESC \
         LIMIT ?2",
    )
    .bind(customer_id)
    .bind(limit)
    .fetch_all(pool)
    .await?;

    rows.into_iter()
        .map(|r| {
            Ok(LoyaltyLedgerRow {
                id: checked_i32(r.get("id"), "loyalty_ledger_id")?,
                customer_id: checked_i32(r.get("customer_id"), "customer_id")?,
                order_id: r
                    .get::<Option<i64>, _>("order_id")
                    .map(|v| checked_i32(v, "order_id"))
                    .transpose()?,
                points_earned: checked_i32(r.get("points_earned"), "points_earned")?,
                points_used: checked_i32(r.get("points_used"), "points_used")?,
                notes: r.get("notes"),
                created_at: r.get("created_at"),
            })
        })
        .collect()
}
