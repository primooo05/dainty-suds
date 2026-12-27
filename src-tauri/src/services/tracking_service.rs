use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::orders::{
    OrderStatus, TrackedOrderRow, TrackingHistoryRow, UpdateOrderStatusRequest,
};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    tracking_repo,
};
use crate::services::validation::clean_optional;

const DEFAULT_COMPLETED_LIMIT: i64 = 50;

/// Single source of truth validating `OrderStatus` lifecycle transitions.
pub fn validate_transition(current: OrderStatus, next: OrderStatus) -> Result<(), AppError> {
    if current == next {
        return Err(AppError::Validation {
            field: "next_status".to_string(),
            message: format!("Order is already in status {}.", current.as_str()),
        });
    }
    if current.is_final() {
        return Err(AppError::Validation {
            field: "next_status".to_string(),
            message: format!("Order is already in final status {}.", current.as_str()),
        });
    }
    if !current.next_allowed().contains(&next) {
        return Err(AppError::Validation {
            field: "next_status".to_string(),
            message: format!(
                "Illegal transition from {} to {}.",
                current.as_str(),
                next.as_str()
            ),
        });
    }
    Ok(())
}

pub async fn list_tracked_orders(
    pool: &SqlitePool,
    include_completed: bool,
    completed_limit: Option<i32>,
) -> Result<Vec<TrackedOrderRow>, AppError> {
    let limit = completed_limit
        .map(|l| i64::from(l.clamp(1, 200)))
        .unwrap_or(DEFAULT_COMPLETED_LIMIT);
    tracking_repo::list_tracked_orders(pool, include_completed, limit).await
}

pub async fn get_tracking_history(
    pool: &SqlitePool,
    order_id: i32,
) -> Result<Vec<TrackingHistoryRow>, AppError> {
    let oid = i64::from(order_id);
    if tracking_repo::find_status(pool, oid).await?.is_none() {
        return Err(AppError::NotFound {
            entity: "Order".to_string(),
        });
    }
    tracking_repo::list_history(pool, oid).await
}

/// Atomically advances an order's status using compare-and-set, writes immutable tracking
/// history, notification record, and audit log entry.
pub async fn update_order_status(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateOrderStatusRequest,
) -> Result<TrackedOrderRow, AppError> {
    let order_id = i64::from(req.order_id);
    let remarks = clean_optional(req.remarks.as_deref());
    let staff_id = i64::from(actor.user_id);

    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let current = tracking_repo::find_status(&mut *tx, order_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Order".to_string(),
        })?;

    validate_transition(current, req.next_status)?;

    let updated = tracking_repo::update_status(
        &mut *tx,
        order_id,
        current,
        req.next_status,
        remarks.as_deref(),
    )
    .await?;
    if !updated {
        return Err(AppError::Conflict {
            message: "Order status changed concurrently. Please refresh and try again.".to_string(),
        });
    }

    tracking_repo::insert_history(
        &mut *tx,
        order_id,
        req.next_status,
        remarks.as_deref(),
        Some(staff_id),
    )
    .await?;

    let message = match remarks.as_deref() {
        Some(note) => format!(
            "Order #{order_id} moved from {} to {}: {note}",
            current.as_str(),
            req.next_status.as_str()
        ),
        None => format!(
            "Order #{order_id} moved from {} to {}.",
            current.as_str(),
            req.next_status.as_str()
        ),
    };
    tracking_repo::insert_notification(&mut *tx, order_id, req.next_status.as_str(), &message)
        .await?;

    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(staff_id),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "ORDER",
            action: "ORDER_STATUS_CHANGED",
            target_entity: Some("orders"),
            target_id: Some(order_id),
            details: Some(&message),
        },
    )
    .await?;

    tx.commit().await?;

    let updated_row = tracking_repo::find_tracked_order(pool, order_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Order".to_string(),
        })?;

    // Best-effort SMS notification matching reference OrderTrackingNotifier.java.
    // Never fails the already-committed order status transition if Termux is offline.
    if matches!(
        req.next_status,
        OrderStatus::ReadyForPickup | OrderStatus::ReadyForDelivery
    ) {
        let first_name = updated_row
            .customer_name
            .split_whitespace()
            .next()
            .unwrap_or(&updated_row.customer_name);
        crate::services::sms_service::notify_order_status_best_effort(
            pool,
            order_id,
            first_name,
            &updated_row.customer_phone,
            req.next_status,
            Some(staff_id),
        )
        .await;
    }

    Ok(updated_row)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::models::auth::{PermissionModule, Role};
    use crate::services::auth_service::{self, PermissionAction};
    use crate::services::order_service::{self, tests as order_fixtures};
    use crate::state::{AppConfig, AppState};
    use std::path::PathBuf;

    #[test]
    fn transition_matrix_allows_only_legal_steps() {
        assert!(validate_transition(OrderStatus::Received, OrderStatus::Ongoing).is_ok());
        assert!(validate_transition(OrderStatus::Ongoing, OrderStatus::ReadyForPickup).is_ok());
        assert!(validate_transition(OrderStatus::Ongoing, OrderStatus::ReadyForDelivery).is_ok());
        assert!(validate_transition(OrderStatus::ReadyForPickup, OrderStatus::Completed).is_ok());
        assert!(validate_transition(OrderStatus::ReadyForDelivery, OrderStatus::Completed).is_ok());

        // Illegal skips, backwards, self, and terminal exits.
        let illegal = [
            (OrderStatus::Received, OrderStatus::Received),
            (OrderStatus::Received, OrderStatus::ReadyForPickup),
            (OrderStatus::Received, OrderStatus::ReadyForDelivery),
            (OrderStatus::Received, OrderStatus::Completed),
            (OrderStatus::Ongoing, OrderStatus::Received),
            (OrderStatus::Ongoing, OrderStatus::Ongoing),
            (OrderStatus::Ongoing, OrderStatus::Completed),
            (OrderStatus::ReadyForPickup, OrderStatus::Ongoing),
            (OrderStatus::ReadyForPickup, OrderStatus::ReadyForDelivery),
            (OrderStatus::ReadyForPickup, OrderStatus::ReadyForPickup),
            (OrderStatus::ReadyForDelivery, OrderStatus::ReadyForPickup),
            (OrderStatus::ReadyForDelivery, OrderStatus::Ongoing),
            (OrderStatus::Completed, OrderStatus::Received),
            (OrderStatus::Completed, OrderStatus::Ongoing),
            (OrderStatus::Completed, OrderStatus::Completed),
        ];
        for (from, to) in illegal {
            let err = validate_transition(from, to).expect_err("must reject illegal transition");
            assert!(
                matches!(err, AppError::Validation { .. }),
                "expected Validation for {from:?} -> {to:?}, got {err:?}"
            );
        }
    }

    #[tokio::test]
    async fn full_lifecycle_releases_machine_and_records_history() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = order_fixtures::seed_admin(&pool).await;
        let created = order_service::create_order(
            &pool,
            &actor,
            order_fixtures::order_request("09174445555", 2),
        )
        .await
        .expect("create order");
        let oid = created.order_id;

        // Machine 2 occupied while RECEIVED.
        let cat = order_service::get_cashier_catalog(&pool)
            .await
            .expect("cat");
        assert_eq!(cat.occupied_machines, vec![2]);

        // RECEIVED -> ONGOING (machine 2 still occupied).
        let ongoing = update_order_status(
            &pool,
            &actor,
            UpdateOrderStatusRequest {
                order_id: oid,
                next_status: OrderStatus::Ongoing,
                remarks: Some("Loaded in WM 2".to_string()),
            },
        )
        .await
        .expect("ongoing");
        assert_eq!(ongoing.status, OrderStatus::Ongoing);
        assert_eq!(ongoing.remarks.as_deref(), Some("Loaded in WM 2"));
        assert_eq!(
            ongoing.allowed_next,
            vec![OrderStatus::ReadyForPickup, OrderStatus::ReadyForDelivery]
        );
        let cat = order_service::get_cashier_catalog(&pool)
            .await
            .expect("cat");
        assert_eq!(cat.occupied_machines, vec![2]);

        // Illegal jump rejected and leaves state untouched.
        assert!(matches!(
            update_order_status(
                &pool,
                &actor,
                UpdateOrderStatusRequest {
                    order_id: oid,
                    next_status: OrderStatus::Completed,
                    remarks: None,
                },
            )
            .await,
            Err(AppError::Validation { .. })
        ));

        // ONGOING -> READY_FOR_PICKUP frees machine 2.
        let ready = update_order_status(
            &pool,
            &actor,
            UpdateOrderStatusRequest {
                order_id: oid,
                next_status: OrderStatus::ReadyForPickup,
                remarks: None,
            },
        )
        .await
        .expect("ready");
        assert_eq!(ready.status, OrderStatus::ReadyForPickup);
        assert_eq!(ready.allowed_next, vec![OrderStatus::Completed]);
        let cat = order_service::get_cashier_catalog(&pool)
            .await
            .expect("cat");
        assert!(cat.occupied_machines.is_empty());

        // READY_FOR_PICKUP -> COMPLETED.
        let done = update_order_status(
            &pool,
            &actor,
            UpdateOrderStatusRequest {
                order_id: oid,
                next_status: OrderStatus::Completed,
                remarks: Some("Claimed by customer".to_string()),
            },
        )
        .await
        .expect("completed");
        assert_eq!(done.status, OrderStatus::Completed);
        assert!(done.allowed_next.is_empty());

        // Active-only excludes completed; include_completed returns it.
        assert!(list_tracked_orders(&pool, false, None)
            .await
            .expect("active")
            .is_empty());
        assert_eq!(
            list_tracked_orders(&pool, true, None)
                .await
                .expect("all")
                .len(),
            1
        );

        // History has all 4 statuses in chronological order.
        let history = get_tracking_history(&pool, oid).await.expect("history");
        assert_eq!(history.len(), 4);
        assert_eq!(history[0].status, OrderStatus::Received);
        assert_eq!(history[1].status, OrderStatus::Ongoing);
        assert_eq!(history[2].status, OrderStatus::ReadyForPickup);
        assert_eq!(history[3].status, OrderStatus::Completed);
        assert_eq!(history[3].changed_by_name.as_deref(), Some("Test Admin"));

        // Notifications and audit logs persisted.
        let notif_count: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM order_notifications WHERE order_id = ?1")
                .bind(oid)
                .fetch_one(&pool)
                .await
                .expect("notif count");
        assert_eq!(notif_count, 4);

        let audit_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM audit_logs WHERE action = 'ORDER_STATUS_CHANGED' AND target_id = ?1",
        )
        .bind(oid)
        .fetch_one(&pool)
        .await
        .expect("audit count");
        assert_eq!(audit_count, 3);
    }

    #[tokio::test]
    async fn missing_order_and_rbac_guards() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = order_fixtures::seed_admin(&pool).await;

        assert!(matches!(
            get_tracking_history(&pool, 9999).await,
            Err(AppError::NotFound { .. })
        ));
        assert!(matches!(
            update_order_status(
                &pool,
                &actor,
                UpdateOrderStatusRequest {
                    order_id: 9999,
                    next_status: OrderStatus::Ongoing,
                    remarks: None,
                },
            )
            .await,
            Err(AppError::NotFound { .. })
        ));

        let state = AppState::new(
            pool,
            AppConfig {
                db_path: PathBuf::from(":memory:"),
                app_version: "0.1.0".to_string(),
            },
        );
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::Tracking,
                PermissionAction::Edit
            )
            .await,
            Err(AppError::Unauthorized)
        ));
        *state.session.write().await = Some(Session {
            user_id: 2,
            email: "cashier@daintysuds.local".to_string(),
            display_name: "Test Cashier".to_string(),
            role: Role::Cashier,
            issued_at: "2026-12-27T00:00:00.000Z".to_string(),
        });
        assert!(auth_service::require_module_action(
            &state,
            PermissionModule::Tracking,
            PermissionAction::Edit
        )
        .await
        .is_ok());
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::Tracking,
                PermissionAction::Delete
            )
            .await,
            Err(AppError::Forbidden)
        ));
    }
}
