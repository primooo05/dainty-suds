use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::master_data::{
    AdjustLoyaltyRequest, CreateCustomerRequest, CustomerRow, CustomerStatus, CustomerSummary,
    LoyaltyLedgerRow, UpdateCustomerRequest,
};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    customer_repo,
};
use crate::services::validation::{
    clean_optional, validate_optional_email, validate_phone, validate_required,
};

const DEFAULT_LEDGER_LIMIT: i64 = 100;

pub async fn list_customers(pool: &SqlitePool) -> Result<Vec<CustomerRow>, AppError> {
    customer_repo::list_customers(pool).await
}

pub async fn get_customer_summary(pool: &SqlitePool) -> Result<CustomerSummary, AppError> {
    customer_repo::get_customer_summary(pool).await
}

pub async fn create_customer(
    pool: &SqlitePool,
    actor: &Session,
    req: CreateCustomerRequest,
) -> Result<CustomerRow, AppError> {
    let first_name = validate_required("first_name", &req.first_name, "First name is required.")?;
    let last_name = validate_required("last_name", &req.last_name, "Last name is required.")?;
    let middle_name = clean_optional(req.middle_name.as_deref());
    let phone_number = validate_phone(&req.phone_number, true)?;
    let address = clean_optional(req.address.as_deref());
    let email = validate_optional_email(req.email.as_deref())?;

    let id = customer_repo::insert_customer(
        pool,
        &first_name,
        &last_name,
        middle_name.as_deref(),
        &phone_number,
        address.as_deref(),
        email.as_deref(),
    )
    .await?;

    let details = format!("Created customer '{first_name} {last_name}' ({phone_number})");
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "CUSTOMER",
            action: "CUSTOMER_CREATED",
            target_entity: Some("customers"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await;

    customer_repo::find_customer_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Customer".to_string(),
        })
}

pub async fn update_customer(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateCustomerRequest,
) -> Result<CustomerRow, AppError> {
    let id = i64::from(req.id);
    let first_name = validate_required("first_name", &req.first_name, "First name is required.")?;
    let last_name = validate_required("last_name", &req.last_name, "Last name is required.")?;
    let middle_name = clean_optional(req.middle_name.as_deref());
    let phone_number = validate_phone(&req.phone_number, true)?;
    let address = clean_optional(req.address.as_deref());
    let email = validate_optional_email(req.email.as_deref())?;

    let updated = customer_repo::update_customer(
        pool,
        id,
        &first_name,
        &last_name,
        middle_name.as_deref(),
        &phone_number,
        address.as_deref(),
        email.as_deref(),
    )
    .await?;
    if !updated {
        return Err(AppError::NotFound {
            entity: "Customer".to_string(),
        });
    }

    let details = format!("Updated customer '{first_name} {last_name}' ({phone_number})");
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "CUSTOMER",
            action: "CUSTOMER_UPDATED",
            target_entity: Some("customers"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await;

    customer_repo::find_customer_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Customer".to_string(),
        })
}

pub async fn set_customer_status(
    pool: &SqlitePool,
    actor: &Session,
    customer_id: i64,
    status: CustomerStatus,
) -> Result<CustomerRow, AppError> {
    let existing = customer_repo::find_customer_by_id(pool, customer_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Customer".to_string(),
        })?;

    customer_repo::set_customer_status(pool, customer_id, status).await?;

    let details = format!(
        "Set status of '{} {}' to {}",
        existing.first_name,
        existing.last_name,
        status.as_str()
    );
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "CUSTOMER",
            action: "CUSTOMER_STATUS_CHANGED",
            target_entity: Some("customers"),
            target_id: Some(customer_id),
            details: Some(&details),
        },
    )
    .await;

    customer_repo::find_customer_by_id(pool, customer_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Customer".to_string(),
        })
}

/// Atomically adjusts loyalty points inside a transaction, appends an immutable `loyalty_ledger`
/// row, and logs an `audit_logs` entry. Rejects balances below zero.
pub async fn adjust_loyalty_points(
    pool: &SqlitePool,
    actor: &Session,
    req: AdjustLoyaltyRequest,
) -> Result<CustomerRow, AppError> {
    if req.delta_points == 0 {
        return Err(AppError::Validation {
            field: "delta_points".to_string(),
            message: "Points adjustment must be non-zero.".to_string(),
        });
    }
    let notes = validate_required(
        "notes",
        &req.notes,
        "Reason/notes are required for loyalty adjustments.",
    )?;

    let customer_id = i64::from(req.customer_id);
    let delta = i64::from(req.delta_points);

    let mut tx = pool.begin().await?;
    let existing = customer_repo::find_customer_by_id(&mut *tx, customer_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Customer".to_string(),
        })?;

    let Some(new_balance) =
        customer_repo::atomic_adjust_loyalty(&mut *tx, customer_id, delta).await?
    else {
        return Err(AppError::Validation {
            field: "delta_points".to_string(),
            message: format!(
                "Insufficient loyalty points: available {}, requested deduction {}.",
                existing.loyalty_points,
                req.delta_points.abs()
            ),
        });
    };

    let (earned, used) = if delta > 0 { (delta, 0) } else { (0, -delta) };
    customer_repo::insert_loyalty_ledger(
        &mut *tx,
        customer_id,
        None,
        earned,
        used,
        Some(&notes),
    )
    .await?;

    let details = format!(
        "Loyalty adjusted for '{} {}' ({} -> {}, delta={}): {}",
        existing.first_name, existing.last_name, existing.loyalty_points, new_balance, delta, notes
    );
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "CUSTOMER",
            action: "LOYALTY_ADJUSTED",
            target_entity: Some("customers"),
            target_id: Some(customer_id),
            details: Some(&details),
        },
    )
    .await?;

    tx.commit().await?;

    customer_repo::find_customer_by_id(pool, customer_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Customer".to_string(),
        })
}

pub async fn list_loyalty_ledger(
    pool: &SqlitePool,
    customer_id: i64,
    limit: Option<i32>,
) -> Result<Vec<LoyaltyLedgerRow>, AppError> {
    let capped = limit
        .map(|l| i64::from(l.clamp(1, 500)))
        .unwrap_or(DEFAULT_LEDGER_LIMIT);
    customer_repo::list_loyalty_ledger(pool, customer_id, capped).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::models::auth::{PermissionModule, Role};
    use crate::services::auth_service::{self, PermissionAction};
    use crate::state::{AppConfig, AppState};
    use std::path::PathBuf;

    async fn seed_admin_user(pool: &SqlitePool) -> Session {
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

    #[tokio::test]
    async fn customer_crud_phone_normalization_and_duplicate_conflict() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        let created = create_customer(
            &pool,
            &actor,
            CreateCustomerRequest {
                first_name: "Maria".to_string(),
                last_name: "Santos".to_string(),
                middle_name: None,
                phone_number: "0917-123-4567".to_string(),
                address: Some("Makati".to_string()),
                email: Some("MARIA@example.com".to_string()),
            },
        )
        .await
        .expect("create customer");
        assert_eq!(created.phone_number, "09171234567");
        assert_eq!(created.email.as_deref(), Some("maria@example.com"));
        assert_eq!(created.loyalty_points, 0);
        assert_eq!(created.status, CustomerStatus::Active);

        // Duplicate normalized phone rejected as Conflict
        let dup = create_customer(
            &pool,
            &actor,
            CreateCustomerRequest {
                first_name: "Mario".to_string(),
                last_name: "Cruz".to_string(),
                middle_name: None,
                phone_number: "0917 123 4567".to_string(),
                address: None,
                email: None,
            },
        )
        .await
        .expect_err("duplicate phone must fail");
        assert!(matches!(dup, AppError::Conflict { .. }));

        // Soft deactivate
        let inactive = set_customer_status(&pool, &actor, i64::from(created.id), CustomerStatus::Inactive)
            .await
            .expect("deactivate");
        assert_eq!(inactive.status, CustomerStatus::Inactive);

        let summary = get_customer_summary(&pool).await.expect("summary");
        assert_eq!(summary.total_customers, 1);
        assert_eq!(summary.active_customers, 0);
        assert_eq!(summary.new_this_month, 1);
    }

    #[tokio::test]
    async fn loyalty_adjustment_ledger_and_non_negative_bound() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        let customer = create_customer(
            &pool,
            &actor,
            CreateCustomerRequest {
                first_name: "Juan".to_string(),
                last_name: "Dela Cruz".to_string(),
                middle_name: None,
                phone_number: "09181112222".to_string(),
                address: None,
                email: None,
            },
        )
        .await
        .expect("create");

        let earned = adjust_loyalty_points(
            &pool,
            &actor,
            AdjustLoyaltyRequest {
                customer_id: customer.id,
                delta_points: 50,
                notes: "Promo bonus".to_string(),
            },
        )
        .await
        .expect("earn");
        assert_eq!(earned.loyalty_points, 50);

        // Reject redemption exceeding balance
        let err = adjust_loyalty_points(
            &pool,
            &actor,
            AdjustLoyaltyRequest {
                customer_id: customer.id,
                delta_points: -51,
                notes: "Too much".to_string(),
            },
        )
        .await
        .expect_err("must reject negative loyalty");
        assert!(matches!(err, AppError::Validation { .. }));

        let redeemed = adjust_loyalty_points(
            &pool,
            &actor,
            AdjustLoyaltyRequest {
                customer_id: customer.id,
                delta_points: -20,
                notes: "Manual redemption".to_string(),
            },
        )
        .await
        .expect("redeem");
        assert_eq!(redeemed.loyalty_points, 30);

        let ledger = list_loyalty_ledger(&pool, i64::from(customer.id), None)
            .await
            .expect("ledger");
        assert_eq!(ledger.len(), 2);
        assert_eq!(ledger[0].points_used, 20);
        assert_eq!(ledger[0].points_earned, 0);
        assert_eq!(ledger[1].points_earned, 50);
        assert_eq!(ledger[1].points_used, 0);
    }

    #[tokio::test]
    async fn validation_rejects_bad_phone_email_and_empty_loyalty_notes() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        assert!(create_customer(
            &pool,
            &actor,
            CreateCustomerRequest {
                first_name: "Ana".to_string(),
                last_name: "Reyes".to_string(),
                middle_name: None,
                phone_number: "99".to_string(),
                address: None,
                email: None,
            },
        )
        .await
        .is_err());

        assert!(create_customer(
            &pool,
            &actor,
            CreateCustomerRequest {
                first_name: "Ana".to_string(),
                last_name: "Reyes".to_string(),
                middle_name: None,
                phone_number: "09171234567".to_string(),
                address: None,
                email: Some("not-an-email".to_string()),
            },
        )
        .await
        .is_err());

        let c = create_customer(
            &pool,
            &actor,
            CreateCustomerRequest {
                first_name: "Ana".to_string(),
                last_name: "Reyes".to_string(),
                middle_name: None,
                phone_number: "09171234567".to_string(),
                address: None,
                email: None,
            },
        )
        .await
        .expect("create");

        assert!(adjust_loyalty_points(
            &pool,
            &actor,
            AdjustLoyaltyRequest {
                customer_id: c.id,
                delta_points: 10,
                notes: "   ".to_string(),
            },
        )
        .await
        .is_err());
    }

    #[tokio::test]
    async fn rbac_allows_cashier_customer_edit_but_denies_delete() {
        let pool = init_in_memory_pool().await.expect("pool");
        let state = AppState::new(
            pool,
            AppConfig {
                db_path: PathBuf::from(":memory:"),
                app_version: "0.1.0".to_string(),
            },
        );
        *state.session.write().await = Some(Session {
            user_id: 2,
            email: "cashier@daintysuds.local".to_string(),
            display_name: "Test Cashier".to_string(),
            role: Role::Cashier,
            issued_at: "2026-12-27T00:00:00.000Z".to_string(),
        });

        assert!(auth_service::require_module_action(
            &state,
            PermissionModule::Customers,
            PermissionAction::View
        )
        .await
        .is_ok());
        assert!(auth_service::require_module_action(
            &state,
            PermissionModule::Customers,
            PermissionAction::Edit
        )
        .await
        .is_ok());
        let err = auth_service::require_module_action(
            &state,
            PermissionModule::Customers,
            PermissionAction::Delete,
        )
        .await
        .expect_err("cashier must be denied CUSTOMERS Delete");
        assert!(matches!(err, AppError::Forbidden));
    }
}
