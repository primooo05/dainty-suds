//! Deterministic SQLite query-plan and schema-invariant regression tests.
//!
//! Guards against accidental full table scans on hot repository queries
//! (e.g. non-sargable predicates) and verifies no table uses `ON DELETE CASCADE`.

use std::str::FromStr;
use std::time::Duration;

use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{Row, SqlitePool};

async fn migrated_pool() -> SqlitePool {
    let options = SqliteConnectOptions::from_str("sqlite::memory:")
        .expect("parse sqlite memory uri")
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(5));

    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .expect("connect sqlite memory pool");

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");

    pool
}

async fn explain_details(pool: &SqlitePool, sql: &str) -> Vec<String> {
    let explain_sql = format!("EXPLAIN QUERY PLAN {sql}");
    let rows = sqlx::query(sqlx::AssertSqlSafe(explain_sql))
        .fetch_all(pool)
        .await
        .unwrap_or_else(|e| panic!("EXPLAIN QUERY PLAN failed for `{sql}`: {e}"));

    rows.into_iter()
        .map(|r| r.get::<String, _>("detail"))
        .collect()
}

fn assert_no_full_scan(label: &str, table: &str, plan: &[String]) {
    let forbidden = format!("SCAN {table}");
    assert!(
        !plan.iter().any(|line| line.starts_with(&forbidden)),
        "{label}: unexpected full table scan on `{table}`.\nPlan:\n{}",
        plan.join("\n")
    );
}

fn assert_uses_index_or_pk(label: &str, expected_substring: &str, plan: &[String]) {
    assert!(
        plan.iter().any(|line| line.contains(expected_substring)),
        "{label}: expected plan containing `{expected_substring}`.\nPlan:\n{}",
        plan.join("\n")
    );
}

#[tokio::test]
async fn schema_has_no_on_delete_cascade_foreign_keys() {
    let pool = migrated_pool().await;
    let tables: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .fetch_all(&pool)
    .await
    .expect("list tables");

    let mut violations = Vec::new();
    for table in tables {
        let pragma = format!("PRAGMA foreign_key_list(\"{table}\")");
        let rows = sqlx::query(sqlx::AssertSqlSafe(pragma))
            .fetch_all(&pool)
            .await
            .expect("foreign_key_list");
        for row in rows {
            let on_delete: String = row.get("on_delete");
            if on_delete.eq_ignore_ascii_case("CASCADE") {
                let target: String = row.get("table");
                violations.push(format!("{table} -> {target} (ON DELETE CASCADE)"));
            }
        }
    }

    assert!(
        violations.is_empty(),
        "Forbidden ON DELETE CASCADE foreign keys found:\n{}",
        violations.join("\n")
    );
}

#[tokio::test]
async fn order_same_service_today_uses_index() {
    let pool = migrated_pool().await;
    // Mirrors order_repo::count_same_service_today (half-open UTC bounds).
    let plan = explain_details(
        &pool,
        "SELECT COUNT(*) FROM orders \
         WHERE customer_id = 1 AND service_id = 1 \
           AND order_date >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', 'utc') \
           AND order_date < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', 'localtime', 'start of day', '+1 day', 'utc')",
    )
    .await;

    assert_no_full_scan("count_same_service_today", "orders", &plan);
    assert_uses_index_or_pk(
        "count_same_service_today",
        "SEARCH orders USING INDEX",
        &plan,
    );
}

#[tokio::test]
async fn order_occupied_machines_uses_tracking_status_index() {
    let pool = migrated_pool().await;
    // Mirrors order_repo::list_occupied_machines.
    let plan = explain_details(
        &pool,
        "SELECT DISTINCT o.washing_machine_no \
         FROM orders o \
         INNER JOIN order_tracking ot ON ot.order_id = o.id \
         WHERE o.washing_machine_no IS NOT NULL \
           AND ot.status IN ('RECEIVED', 'ONGOING') \
         ORDER BY o.washing_machine_no ASC",
    )
    .await;

    assert_no_full_scan("list_occupied_machines", "order_tracking", &plan);
    assert_no_full_scan("list_occupied_machines", "orders", &plan);
    assert_uses_index_or_pk("list_occupied_machines", "idx_order_tracking_status", &plan);
}

#[tokio::test]
async fn find_tracked_order_seeks_primary_and_unique_indexes() {
    let pool = migrated_pool().await;
    // Mirrors tracking_repo::find_tracked_order via v_order_tracking_full.
    let plan = explain_details(
        &pool,
        "SELECT order_id, status, remarks, machine_no, service_name, \
                delivery_type, rush, total_centavos, order_date, last_updated_at, \
                customer_id, customer_name, customer_phone \
         FROM v_order_tracking_full \
         WHERE order_id = 1",
    )
    .await;

    assert_no_full_scan("find_tracked_order", "ot", &plan);
    assert_no_full_scan("find_tracked_order", "o", &plan);
    assert_no_full_scan("find_tracked_order", "c", &plan);
    assert_uses_index_or_pk("find_tracked_order", "SEARCH ot USING", &plan);
}

#[tokio::test]
async fn tracking_history_lookup_uses_order_id_index() {
    let pool = migrated_pool().await;
    // Mirrors tracking_repo::list_history.
    let plan = explain_details(
        &pool,
        "SELECT h.id, h.order_id, h.status, h.remarks, h.changed_by, h.changed_at \
         FROM order_tracking_history h \
         LEFT JOIN users u ON u.id = h.changed_by \
         WHERE h.order_id = 1 \
         ORDER BY h.id ASC",
    )
    .await;

    assert_no_full_scan("list_history", "h", &plan);
    assert_uses_index_or_pk("list_history", "idx_order_tracking_history_order_id", &plan);
}

#[tokio::test]
async fn customer_lookup_by_phone_uses_unique_index() {
    let pool = migrated_pool().await;
    // Mirrors customer_repo::find_customer_by_phone.
    let plan = explain_details(
        &pool,
        "SELECT id, first_name, last_name, phone_number FROM customers WHERE phone_number = '09171234567'",
    )
    .await;

    assert_no_full_scan("find_customer_by_phone", "customers", &plan);
    assert_uses_index_or_pk(
        "find_customer_by_phone",
        "SEARCH customers USING INDEX",
        &plan,
    );
}

#[tokio::test]
async fn loyalty_ledger_lookup_uses_customer_id_index() {
    let pool = migrated_pool().await;
    // Mirrors customer_repo::list_loyalty_ledger.
    let plan = explain_details(
        &pool,
        "SELECT id, customer_id, order_id, points_earned, points_used, notes, created_at \
         FROM loyalty_ledger \
         WHERE customer_id = 1 \
         ORDER BY id DESC \
         LIMIT 50",
    )
    .await;

    assert_no_full_scan("list_loyalty_ledger", "loyalty_ledger", &plan);
    assert_uses_index_or_pk(
        "list_loyalty_ledger",
        "idx_loyalty_ledger_customer_id",
        &plan,
    );
}

#[tokio::test]
async fn inventory_movements_lookup_uses_product_id_index() {
    let pool = migrated_pool().await;
    // Mirrors product_repo::list_inventory_movements.
    let plan = explain_details(
        &pool,
        "SELECT m.id, m.product_id, m.user_id, m.order_id, m.movement_type \
         FROM inventory_movements m \
         LEFT JOIN users u ON u.id = m.user_id \
         WHERE m.product_id = 1 \
         ORDER BY m.id DESC \
         LIMIT 50",
    )
    .await;

    assert_no_full_scan("list_inventory_movements", "m", &plan);
    assert_uses_index_or_pk(
        "list_inventory_movements",
        "idx_inventory_movements_product_id",
        &plan,
    );
}

#[tokio::test]
async fn user_auth_lookup_by_email_uses_unique_index() {
    let pool = migrated_pool().await;
    // Mirrors user_repo::find_auth_by_email.
    let plan = explain_details(
        &pool,
        "SELECT u.id, u.email, u.password_hash, r.name AS role_name, u.is_active \
         FROM users u \
         INNER JOIN roles r ON r.id = u.role_id \
         WHERE u.email = 'admin@example.com'",
    )
    .await;

    assert_no_full_scan("find_auth_by_email", "u", &plan);
    assert_uses_index_or_pk("find_auth_by_email", "SEARCH u USING INDEX", &plan);
}
