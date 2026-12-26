use std::{path::Path, time::Duration};

use sqlx::{
    sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous},
    Row, SqlitePool,
};

use crate::{error::AppError, models::health::DbHealthResponse};

/// Opens (or creates) the embedded SQLite database with strict integrity PRAGMAs
/// and runs pending SQLx migrations.
pub async fn init_pool(db_path: &Path) -> Result<SqlitePool, AppError> {
    if let Some(parent) = db_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|err| {
                AppError::Internal(format!("failed to create database directory: {err}"))
            })?;
        }
    }

    let options = SqliteConnectOptions::new()
        .filename(db_path)
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .busy_timeout(Duration::from_secs(5));

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await?;

    run_migrations(&pool).await?;
    Ok(pool)
}

/// Opens an isolated in-memory SQLite pool (used by automated tests).
#[cfg(test)]
pub async fn init_in_memory_pool() -> Result<SqlitePool, AppError> {
    use std::str::FromStr;

    let options = SqliteConnectOptions::from_str("sqlite::memory:")?
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(5));

    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await?;

    run_migrations(&pool).await?;
    Ok(pool)
}

async fn run_migrations(pool: &SqlitePool) -> Result<(), AppError> {
    sqlx::migrate!("./migrations")
        .run(pool)
        .await
        .map_err(|err| AppError::Internal(format!("failed to run database migrations: {err}")))?;
    Ok(())
}

/// Verifies database connectivity, integrity PRAGMAs, and baseline schema/seed state.
pub async fn ping_db(pool: &SqlitePool, app_version: &str) -> Result<DbHealthResponse, AppError> {
    let ping: i64 = sqlx::query_scalar("SELECT 1").fetch_one(pool).await?;
    if ping != 1 {
        return Err(AppError::Internal("unexpected ping response".to_string()));
    }

    let foreign_keys: i64 = sqlx::query_scalar("PRAGMA foreign_keys")
        .fetch_one(pool)
        .await?;

    let journal_mode: String = sqlx::query_scalar("PRAGMA journal_mode")
        .fetch_one(pool)
        .await?;

    let counts = sqlx::query(
        "SELECT
            (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_sqlx_%') AS table_count,
            (SELECT COUNT(*) FROM roles) AS role_count,
            (SELECT COUNT(*) FROM services) AS service_count,
            (SELECT COUNT(*) FROM products WHERE is_addon = 1) AS addon_count,
            (SELECT COUNT(*) FROM _sqlx_migrations WHERE success = 1) AS migration_count",
    )
    .fetch_one(pool)
    .await?;

    let table_count: i64 = counts.try_get("table_count")?;
    let role_count: i64 = counts.try_get("role_count")?;
    let service_count: i64 = counts.try_get("service_count")?;
    let addon_count: i64 = counts.try_get("addon_count")?;
    let migration_count: i64 = counts.try_get("migration_count")?;

    Ok(DbHealthResponse {
        status: "OK".to_string(),
        app_version: app_version.to_string(),
        foreign_keys_enabled: foreign_keys == 1,
        journal_mode: journal_mode.to_uppercase(),
        table_count: table_count as u32,
        migration_count: migration_count as u32,
        role_count: role_count as u32,
        service_count: service_count as u32,
        addon_count: addon_count as u32,
    })
}

/// Shared admin user/session fixture for service integration tests.
#[cfg(test)]
pub async fn seed_admin_session(pool: &SqlitePool) -> crate::models::auth::Session {
    use crate::models::auth::{Role, Session};

    let role_id: i64 = sqlx::query_scalar("SELECT id FROM roles WHERE name = 'ADMIN'")
        .fetch_one(pool)
        .await
        .expect("admin role");
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users (email, first_name, last_name, password_hash, role_id) \
         VALUES ('admin@daintysuds.local', 'Test', 'Admin', 'hash', ?1) RETURNING id",
    )
    .bind(role_id)
    .fetch_one(pool)
    .await
    .expect("insert admin");
    Session {
        user_id: id as i32,
        email: "admin@daintysuds.local".to_string(),
        display_name: "Test Admin".to_string(),
        role: Role::Admin,
        issued_at: "2026-12-27T00:00:00.000Z".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn migrations_and_seed_data_apply_cleanly() {
        let pool = init_in_memory_pool().await.expect("pool init failed");
        let health = ping_db(&pool, "0.1.0").await.expect("ping failed");

        assert_eq!(health.status, "OK");
        assert!(health.foreign_keys_enabled);
        assert_eq!(health.migration_count, 5);
        assert_eq!(health.role_count, 2);
        assert_eq!(health.service_count, 4);
        assert_eq!(health.addon_count, 6);
        assert!(health.table_count >= 18);
    }

    #[tokio::test]
    async fn financial_records_reject_negative_values() {
        let pool = init_in_memory_pool().await.expect("pool init failed");

        let res = sqlx::query(
            "INSERT INTO services (code, display_name, unit_price_centavos) VALUES ('BAD', 'Bad', -100)",
        )
        .execute(&pool)
        .await;

        assert!(res.is_err(), "CHECK constraint must reject negative price");
    }

    #[tokio::test]
    async fn customer_delete_is_restricted_when_orders_exist() {
        let pool = init_in_memory_pool().await.expect("pool init failed");

        let customer_id: i64 = sqlx::query_scalar(
            "INSERT INTO customers (first_name, last_name, phone_number) VALUES ('Ana', 'Reyes', '09171234567') RETURNING id",
        )
        .fetch_one(&pool)
        .await
        .expect("insert customer");

        let service_id: i64 =
            sqlx::query_scalar("SELECT id FROM services WHERE code = 'WASH_ONLY'")
                .fetch_one(&pool)
                .await
                .expect("fetch service");

        sqlx::query(
            "INSERT INTO orders (customer_id, service_id, service_name_snapshot, service_price_centavos, delivery_type, payment_type, weight_grams, subtotal_centavos, total_centavos)
             VALUES (?, ?, 'Wash Only', 7000, 'PICKUP', 'CASH', 5000, 7000, 7000)",
        )
        .bind(customer_id)
        .bind(service_id)
        .execute(&pool)
        .await
        .expect("insert order");

        let delete_res = sqlx::query("DELETE FROM customers WHERE id = ?")
            .bind(customer_id)
            .execute(&pool)
            .await;

        assert!(
            delete_res.is_err(),
            "ON DELETE RESTRICT must block deleting customer referenced by orders"
        );
    }

    #[tokio::test]
    async fn tracking_view_joins_customer_and_service_without_trigger() {
        let pool = init_in_memory_pool().await.expect("pool init failed");

        let customer_id: i64 = sqlx::query_scalar(
            "INSERT INTO customers (first_name, last_name, phone_number) VALUES ('Ben', 'Cruz', '09181234567') RETURNING id",
        )
        .fetch_one(&pool)
        .await
        .expect("insert customer");

        let service_id: i64 =
            sqlx::query_scalar("SELECT id FROM services WHERE code = 'FULL_SERVICE'")
                .fetch_one(&pool)
                .await
                .expect("fetch service");

        let order_id: i64 = sqlx::query_scalar(
            "INSERT INTO orders (customer_id, service_id, service_name_snapshot, service_price_centavos, delivery_type, payment_type, weight_grams, subtotal_centavos, total_centavos)
             VALUES (?, ?, 'Full Service', 17500, 'DELIVERY', 'GCASH', 6500, 17500, 17500) RETURNING id",
        )
        .bind(customer_id)
        .bind(service_id)
        .fetch_one(&pool)
        .await
        .expect("insert order");

        sqlx::query(
            "INSERT INTO order_tracking (order_id, status, machine_no) VALUES (?, 'RECEIVED', 1)",
        )
        .bind(order_id)
        .execute(&pool)
        .await
        .expect("insert tracking");

        let row = sqlx::query(
            "SELECT customer_name, customer_phone, service_name, status FROM v_order_tracking_full WHERE order_id = ?",
        )
        .bind(order_id)
        .fetch_one(&pool)
        .await
        .expect("select view");

        let customer_name: String = row.try_get("customer_name").expect("name");
        let service_name: String = row.try_get("service_name").expect("service");
        let status: String = row.try_get("status").expect("status");

        assert_eq!(customer_name, "Ben Cruz");
        assert_eq!(service_name, "Full Service");
        assert_eq!(status, "RECEIVED");
    }

    #[tokio::test]
    async fn file_backed_pool_enables_wal_and_foreign_keys() {
        let dir =
            std::env::temp_dir().join(format!("dainty_suds_phase0_test_{}", std::process::id()));
        let db_path = dir.join("test.db");

        let pool = init_pool(&db_path).await.expect("file pool init failed");
        let health = ping_db(&pool, "0.1.0").await.expect("ping failed");
        pool.close().await;
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(health.status, "OK");
        assert_eq!(health.journal_mode, "WAL");
        assert!(health.foreign_keys_enabled);
        assert_eq!(health.migration_count, 5);
    }
}
