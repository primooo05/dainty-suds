//! Parameterized SQLite repositories.
//! No Tauri window/state dependencies allowed here.

pub mod audit_log_repo;
pub mod backup_repo;
pub mod category_repo;
pub mod customer_repo;
pub mod dashboard_repo;
pub mod order_repo;
pub mod product_repo;
pub mod receipt_repo;
pub mod role_repo;
pub mod service_repo;
pub mod sms_log_repo;
pub mod supplier_repo;
pub mod tracking_repo;
pub mod transaction_repo;
pub mod user_repo;

use sqlx::{QueryBuilder, Sqlite};

use crate::error::AppError;

/// Safely narrows SQLite `INTEGER` (`i64`) IDs/counts/amounts to IPC `i32`.
pub(crate) fn checked_i32(value: i64, context: &str) -> Result<i32, AppError> {
    i32::try_from(value).map_err(|_| AppError::Validation {
        field: context.to_string(),
        message: format!("{context} value is out of range."),
    })
}

/// Appends half-open indexed UTC bounds derived from local `YYYY-MM-DD` date strings
/// without wrapping the indexed timestamp column in a SQL function.
pub(crate) fn push_date_bounds(
    qb: &mut QueryBuilder<Sqlite>,
    column: &'static str,
    date_from: Option<String>,
    date_to: Option<String>,
) {
    if let Some(from) = date_from {
        qb.push(" AND ")
            .push(column)
            .push(" >= strftime('%Y-%m-%dT%H:%M:%fZ', ")
            .push_bind(from)
            .push(", 'start of day', 'utc')");
    }
    if let Some(to) = date_to {
        qb.push(" AND ")
            .push(column)
            .push(" < strftime('%Y-%m-%dT%H:%M:%fZ', ")
            .push_bind(to)
            .push(", 'start of day', '+1 day', 'utc')");
    }
}

/// Builds a case-insensitive LIKE pattern using backslash-safe escaping is unnecessary
/// because SQLite `LIKE ... ESCAPE '\'` handles literals cleanly.
pub(crate) fn escape_like_pattern(raw: &str) -> String {
    let escaped = raw
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%{escaped}%")
}
