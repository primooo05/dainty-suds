use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::master_data::{
    AdjustStockRequest, CreateProductRequest, InventoryMovementRow, InventorySummary,
    LowStockProductRow, MovementType, ProductRow, ProductStatus, UpdateProductRequest,
};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    category_repo,
    product_repo::{self, NewProduct},
    supplier_repo,
};
use crate::services::validation::{clean_optional, validate_non_negative, validate_required};

const MAX_REORDER_THRESHOLD: i32 = 10_000;
const DEFAULT_MOVEMENT_LIMIT: i64 = 100;

/// Derives stock status from tracking mode, current quantity, and threshold.
pub fn compute_product_status(
    track_stock: bool,
    quantity: i32,
    reorder_threshold: i32,
    discontinued: bool,
) -> ProductStatus {
    if discontinued {
        return ProductStatus::Discontinued;
    }
    if !track_stock {
        return ProductStatus::Available;
    }
    if quantity <= 0 {
        ProductStatus::OutOfStock
    } else if quantity <= reorder_threshold {
        ProductStatus::LowStock
    } else {
        ProductStatus::Available
    }
}

// ============================================================
// Products & Stock Adjustments
// ============================================================

pub async fn list_products(
    pool: &SqlitePool,
    include_discontinued: bool,
) -> Result<Vec<ProductRow>, AppError> {
    product_repo::list_products(pool, include_discontinued).await
}

pub async fn list_low_stock_products(pool: &SqlitePool) -> Result<Vec<LowStockProductRow>, AppError> {
    product_repo::list_low_stock_products(pool).await
}

pub async fn get_inventory_summary(pool: &SqlitePool) -> Result<InventorySummary, AppError> {
    let categories = category_repo::list_category_summaries(pool).await?;
    let low_stock = product_repo::list_low_stock_products(pool).await?;

    Ok(InventorySummary {
        categories,
        low_stock_count: low_stock.len() as i32,
    })
}

pub async fn create_product(
    pool: &SqlitePool,
    actor: &Session,
    req: CreateProductRequest,
) -> Result<ProductRow, AppError> {
    let product_name = validate_required(
        "product_name",
        &req.product_name,
        "Product name is required.",
    )?;
    if product_name.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::Validation {
            field: "product_name".to_string(),
            message: "Product name cannot be only numbers.".to_string(),
        });
    }
    let addon_code = normalize_addon_code(req.addon_code.as_deref());
    validate_non_negative("cost_centavos", req.cost_centavos, "Cost cannot be negative.")?;
    validate_non_negative(
        "unit_price_centavos",
        req.unit_price_centavos,
        "Unit price cannot be negative.",
    )?;
    validate_non_negative("quantity", req.quantity, "Quantity cannot be negative.")?;
    validate_threshold(req.reorder_threshold)?;

    if let Some(category_id) = req.category_id {
        if category_repo::find_category_by_id(pool, i64::from(category_id))
            .await?
            .is_none()
        {
            return Err(AppError::NotFound {
                entity: "Category".to_string(),
            });
        }
    }

    if let Some(supplier_id) = req.supplier_id {
        if supplier_repo::find_supplier_by_id(pool, i64::from(supplier_id))
            .await?
            .is_none()
        {
            return Err(AppError::NotFound {
                entity: "Supplier".to_string(),
            });
        }
    }

    let status = compute_product_status(req.track_stock, req.quantity, req.reorder_threshold, false);

    let mut tx = pool.begin().await?;
    let id = product_repo::insert_product(
        &mut *tx,
        NewProduct {
            addon_code: addon_code.as_deref(),
            product_name: &product_name,
            category_id: req.category_id.map(i64::from),
            supplier_id: req.supplier_id.map(i64::from),
            cost_centavos: i64::from(req.cost_centavos),
            unit_price_centavos: i64::from(req.unit_price_centavos),
            quantity: i64::from(req.quantity),
            reorder_threshold: i64::from(req.reorder_threshold),
            track_stock: req.track_stock,
            is_addon: req.is_addon,
            status: status.as_str(),
        },
    )
    .await?;

    if req.quantity > 0 {
        product_repo::insert_inventory_movement(
            &mut *tx,
            id,
            Some(i64::from(actor.user_id)),
            None,
            MovementType::Initial,
            i64::from(req.quantity),
            0,
            i64::from(req.quantity),
            Some("Initial stock on product creation"),
        )
        .await?;
    }

    let details = format!(
        "Added product '{product_name}' (qty={}, threshold={})",
        req.quantity, req.reorder_threshold
    );
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "PRODUCT_CREATED",
            target_entity: Some("products"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await?;

    tx.commit().await?;

    product_repo::find_product_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })
}

pub async fn update_product(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateProductRequest,
) -> Result<ProductRow, AppError> {
    let id = i64::from(req.id);
    let existing = product_repo::find_product_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })?;

    let product_name = validate_required(
        "product_name",
        &req.product_name,
        "Product name is required.",
    )?;
    if product_name.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::Validation {
            field: "product_name".to_string(),
            message: "Product name cannot be only numbers.".to_string(),
        });
    }
    let addon_code = normalize_addon_code(req.addon_code.as_deref());
    validate_non_negative("cost_centavos", req.cost_centavos, "Cost cannot be negative.")?;
    validate_non_negative(
        "unit_price_centavos",
        req.unit_price_centavos,
        "Unit price cannot be negative.",
    )?;
    validate_threshold(req.reorder_threshold)?;

    if let Some(category_id) = req.category_id {
        if category_repo::find_category_by_id(pool, i64::from(category_id))
            .await?
            .is_none()
        {
            return Err(AppError::NotFound {
                entity: "Category".to_string(),
            });
        }
    }

    if let Some(supplier_id) = req.supplier_id {
        if supplier_repo::find_supplier_by_id(pool, i64::from(supplier_id))
            .await?
            .is_none()
        {
            return Err(AppError::NotFound {
                entity: "Supplier".to_string(),
            });
        }
    }

    let status = compute_product_status(
        req.track_stock,
        existing.quantity,
        req.reorder_threshold,
        existing.status == ProductStatus::Discontinued,
    );

    product_repo::update_product(
        pool,
        id,
        addon_code.as_deref(),
        &product_name,
        req.category_id.map(i64::from),
        req.supplier_id.map(i64::from),
        i64::from(req.cost_centavos),
        i64::from(req.unit_price_centavos),
        i64::from(req.reorder_threshold),
        req.track_stock,
        req.is_addon,
        status.as_str(),
    )
    .await?;

    let details = format!(
        "Updated product '{product_name}' (price_centavos={}, threshold={})",
        req.unit_price_centavos, req.reorder_threshold
    );
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "PRODUCT_UPDATED",
            target_entity: Some("products"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await;

    product_repo::find_product_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })
}

/// Atomically adjusts stock inside a transaction, recording an immutable `inventory_movements`
/// entry and an `audit_logs` entry. Rejects updates that would result in negative stock.
pub async fn adjust_stock(
    pool: &SqlitePool,
    actor: &Session,
    req: AdjustStockRequest,
) -> Result<ProductRow, AppError> {
    if req.delta_qty == 0 {
        return Err(AppError::Validation {
            field: "delta_qty".to_string(),
            message: "Stock adjustment quantity must be non-zero.".to_string(),
        });
    }

    match req.movement_type {
        MovementType::Restock | MovementType::Return | MovementType::Initial if req.delta_qty < 0 => {
            return Err(AppError::Validation {
                field: "delta_qty".to_string(),
                message: format!(
                    "{} movement must have a positive quantity.",
                    req.movement_type.as_str()
                ),
            });
        }
        MovementType::SaleDeduction if req.delta_qty > 0 => {
            return Err(AppError::Validation {
                field: "delta_qty".to_string(),
                message: "SALE_DEDUCTION movement must have a negative quantity.".to_string(),
            });
        }
        _ => {}
    }

    let reason = clean_optional(req.reason.as_deref());
    let product_id = i64::from(req.product_id);
    let delta = i64::from(req.delta_qty);

    let mut tx = pool.begin().await?;

    let existing = product_repo::find_product_by_id(&mut *tx, product_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })?;

    if existing.status == ProductStatus::Discontinued {
        return Err(AppError::Conflict {
            message: "Cannot adjust stock for a discontinued product.".to_string(),
        });
    }

    let Some((old_qty, new_qty)) =
        product_repo::atomic_adjust_stock(&mut *tx, product_id, delta).await?
    else {
        return Err(AppError::Validation {
            field: "delta_qty".to_string(),
            message: format!(
                "Insufficient stock for '{}': available {}, requested delta {}.",
                existing.product_name, existing.quantity, req.delta_qty
            ),
        });
    };

    product_repo::insert_inventory_movement(
        &mut *tx,
        product_id,
        Some(i64::from(actor.user_id)),
        None,
        req.movement_type,
        delta,
        old_qty,
        new_qty,
        reason.as_deref(),
    )
    .await?;

    let details = format!(
        "{} '{}' ({} -> {}, delta={})",
        req.movement_type.as_str(),
        existing.product_name,
        old_qty,
        new_qty,
        req.delta_qty
    );
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "STOCK_ADJUSTED",
            target_entity: Some("products"),
            target_id: Some(product_id),
            details: Some(&details),
        },
    )
    .await?;

    tx.commit().await?;

    product_repo::find_product_by_id(pool, product_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })
}

pub async fn discontinue_product(
    pool: &SqlitePool,
    actor: &Session,
    product_id: i64,
) -> Result<ProductRow, AppError> {
    let existing = product_repo::find_product_by_id(pool, product_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })?;

    product_repo::set_product_status(pool, product_id, ProductStatus::Discontinued.as_str())
        .await?;

    let details = format!("Discontinued product '{}'", existing.product_name);
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "PRODUCT_DISCONTINUED",
            target_entity: Some("products"),
            target_id: Some(product_id),
            details: Some(&details),
        },
    )
    .await;

    product_repo::find_product_by_id(pool, product_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })
}

pub async fn restore_product(
    pool: &SqlitePool,
    actor: &Session,
    product_id: i64,
) -> Result<ProductRow, AppError> {
    let existing = product_repo::find_product_by_id(pool, product_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })?;

    let next_status = compute_product_status(
        existing.track_stock,
        existing.quantity,
        existing.reorder_threshold,
        false,
    );
    product_repo::set_product_status(pool, product_id, next_status.as_str()).await?;

    let details = format!(
        "Restored product '{}' as {}",
        existing.product_name,
        next_status.as_str()
    );
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "PRODUCT_RESTORED",
            target_entity: Some("products"),
            target_id: Some(product_id),
            details: Some(&details),
        },
    )
    .await;

    product_repo::find_product_by_id(pool, product_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Product".to_string(),
        })
}

pub async fn list_inventory_movements(
    pool: &SqlitePool,
    product_id: i64,
    limit: Option<i32>,
) -> Result<Vec<InventoryMovementRow>, AppError> {
    let capped = limit
        .map(|l| i64::from(l.clamp(1, 500)))
        .unwrap_or(DEFAULT_MOVEMENT_LIMIT);
    product_repo::list_inventory_movements(pool, product_id, capped).await
}

// ============================================================
// Validation Helpers
// ============================================================

fn validate_threshold(threshold: i32) -> Result<(), AppError> {
    if !(0..=MAX_REORDER_THRESHOLD).contains(&threshold) {
        return Err(AppError::Validation {
            field: "reorder_threshold".to_string(),
            message: format!("Reorder threshold must be between 0 and {MAX_REORDER_THRESHOLD}."),
        });
    }
    Ok(())
}

fn normalize_addon_code(raw: Option<&str>) -> Option<String> {
    clean_optional(raw).map(|s| s.to_uppercase().replace(' ', "_"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::models::auth::{PermissionModule, Role};
    use crate::models::master_data::{CreateCategoryRequest, CreateSupplierRequest};
    use crate::services::auth_service::{self, PermissionAction};
    use crate::services::category_service::{create_category, update_category};
    use crate::services::supplier_service::create_supplier;
    use crate::state::{AppConfig, AppState};
    use std::path::PathBuf;

    fn admin_session() -> Session {
        Session {
            user_id: 1,
            email: "admin@daintysuds.local".to_string(),
            display_name: "Test Admin".to_string(),
            role: Role::Admin,
            issued_at: "2026-12-27T00:00:00.000Z".to_string(),
        }
    }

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
        let mut s = admin_session();
        s.user_id = id as i32;
        s
    }

    #[test]
    fn compute_product_status_covers_all_states() {
        assert_eq!(
            compute_product_status(true, 10, 5, true),
            ProductStatus::Discontinued
        );
        assert_eq!(
            compute_product_status(false, 0, 10, false),
            ProductStatus::Available
        );
        assert_eq!(
            compute_product_status(true, 0, 10, false),
            ProductStatus::OutOfStock
        );
        assert_eq!(
            compute_product_status(true, 10, 10, false),
            ProductStatus::LowStock
        );
        assert_eq!(
            compute_product_status(true, 11, 10, false),
            ProductStatus::Available
        );
    }

    #[tokio::test]
    async fn supplier_product_movement_and_audit_flow() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        let supplier = create_supplier(
            &pool,
            &actor,
            CreateSupplierRequest {
                name: "CleanCo Supplies".to_string(),
                phone_number: Some("0917-555-1234".to_string()),
                email: Some("orders@cleanco.ph".to_string()),
                address: Some("Quezon City".to_string()),
            },
        )
        .await
        .expect("create supplier");

        let product = create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Premium Detergent Bottle".to_string(),
                addon_code: None,
                category_id: Some(1),
                supplier_id: Some(supplier.id),
                cost_centavos: 1200,
                unit_price_centavos: 2000,
                quantity: 15,
                reorder_threshold: 10,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .expect("create product");
        assert_eq!(product.status, ProductStatus::Available);
        assert_eq!(product.supplier_name.as_deref(), Some("CleanCo Supplies"));

        // Deduct 5 -> 10 (hits threshold -> LOW_STOCK)
        let after_deduct = adjust_stock(
            &pool,
            &actor,
            AdjustStockRequest {
                product_id: product.id,
                movement_type: MovementType::SaleDeduction,
                delta_qty: -5,
                reason: Some("Test sale".to_string()),
            },
        )
        .await
        .expect("deduct stock");
        assert_eq!(after_deduct.quantity, 10);
        assert_eq!(after_deduct.status, ProductStatus::LowStock);

        let low = list_low_stock_products(&pool).await.expect("low stock");
        assert!(low.iter().any(|p| p.id == product.id));

        // Restock 8 -> 18 (back to AVAILABLE)
        let after_restock = adjust_stock(
            &pool,
            &actor,
            AdjustStockRequest {
                product_id: product.id,
                movement_type: MovementType::Restock,
                delta_qty: 8,
                reason: Some("Weekly delivery".to_string()),
            },
        )
        .await
        .expect("restock");
        assert_eq!(after_restock.quantity, 18);
        assert_eq!(after_restock.status, ProductStatus::Available);

        // Verify immutable movement history (newest first: RESTOCK, SALE_DEDUCTION, INITIAL)
        let movements = list_inventory_movements(&pool, i64::from(product.id), None)
            .await
            .expect("movements");
        assert_eq!(movements.len(), 3);
        assert_eq!(movements[0].movement_type, MovementType::Restock);
        assert_eq!(movements[0].old_quantity, 10);
        assert_eq!(movements[0].new_quantity, 18);
        assert_eq!(movements[1].movement_type, MovementType::SaleDeduction);
        assert_eq!(movements[2].movement_type, MovementType::Initial);

        // Verify audit logs created
        let audit_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM audit_logs WHERE category = 'INVENTORY' AND action = 'STOCK_ADJUSTED'",
        )
        .fetch_one(&pool)
        .await
        .expect("audit count");
        assert_eq!(audit_count, 2);
    }

    #[tokio::test]
    async fn adjust_stock_blocks_negative_balance_and_leaves_no_movement() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        let product = create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Color Safe Pouch".to_string(),
                addon_code: None,
                category_id: Some(3),
                supplier_id: None,
                cost_centavos: 500,
                unit_price_centavos: 1000,
                quantity: 3,
                reorder_threshold: 5,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .expect("create product");

        let err = adjust_stock(
            &pool,
            &actor,
            AdjustStockRequest {
                product_id: product.id,
                movement_type: MovementType::SaleDeduction,
                delta_qty: -4,
                reason: Some("Too large deduction".to_string()),
            },
        )
        .await
        .expect_err("must reject negative stock");
        assert!(matches!(err, AppError::Validation { .. }));

        let reloaded = product_repo::find_product_by_id(&pool, i64::from(product.id))
            .await
            .expect("reload")
            .expect("exists");
        assert_eq!(reloaded.quantity, 3);

        let movements = list_inventory_movements(&pool, i64::from(product.id), None)
            .await
            .expect("movements");
        assert_eq!(movements.len(), 1, "failed deduction must not write movement");
    }

    #[tokio::test]
    async fn concurrent_deductions_cannot_drive_stock_negative() {
        let dir = std::env::temp_dir().join(format!(
            "dainty_suds_stock_race_{}",
            std::process::id()
        ));
        let db_path = dir.join("race.db");
        let pool = crate::db::init_pool(&db_path).await.expect("file pool");
        let actor = seed_admin_user(&pool).await;

        let product = create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Race Test Soap".to_string(),
                addon_code: None,
                category_id: Some(1),
                supplier_id: None,
                cost_centavos: 100,
                unit_price_centavos: 200,
                quantity: 5,
                reorder_threshold: 2,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .expect("create");

        let mut handles = Vec::new();
        for _ in 0..8 {
            let pool_c = pool.clone();
            let actor_c = actor.clone();
            let pid = product.id;
            handles.push(tokio::spawn(async move {
                adjust_stock(
                    &pool_c,
                    &actor_c,
                    AdjustStockRequest {
                        product_id: pid,
                        movement_type: MovementType::SaleDeduction,
                        delta_qty: -1,
                        reason: Some("Concurrent deduct".to_string()),
                    },
                )
                .await
            }));
        }

        let mut ok_count = 0usize;
        let mut err_count = 0usize;
        for h in handles {
            match h.await.expect("join") {
                Ok(_) => ok_count += 1,
                Err(_) => err_count += 1,
            }
        }

        let final_prod = product_repo::find_product_by_id(&pool, i64::from(product.id))
            .await
            .expect("reload")
            .expect("exists");
        pool.close().await;
        let _ = std::fs::remove_dir_all(&dir);

        assert_eq!(ok_count, 5);
        assert_eq!(err_count, 3);
        assert_eq!(final_prod.quantity, 0);
        assert_eq!(final_prod.status, ProductStatus::OutOfStock);
    }

    #[tokio::test]
    async fn validation_rejects_negative_prices_and_bad_inputs() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        assert!(create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Bad Cost".to_string(),
                addon_code: None,
                category_id: None,
                supplier_id: None,
                cost_centavos: -1,
                unit_price_centavos: 100,
                quantity: 0,
                reorder_threshold: 5,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .is_err());

        assert!(create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "12345".to_string(),
                addon_code: None,
                category_id: None,
                supplier_id: None,
                cost_centavos: 100,
                unit_price_centavos: 100,
                quantity: 0,
                reorder_threshold: 5,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .is_err());

        assert!(create_supplier(
            &pool,
            &actor,
            CreateSupplierRequest {
                name: "Bad Phone Co".to_string(),
                phone_number: Some("123".to_string()),
                email: None,
                address: None,
            },
        )
        .await
        .is_err());
    }

    #[tokio::test]
    async fn discontinue_hides_from_low_stock_and_blocks_adjustments() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        let product = create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Old Fabcon".to_string(),
                addon_code: None,
                category_id: Some(2),
                supplier_id: None,
                cost_centavos: 500,
                unit_price_centavos: 1000,
                quantity: 1,
                reorder_threshold: 10,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .expect("create");

        let discontinued = discontinue_product(&pool, &actor, i64::from(product.id))
            .await
            .expect("discontinue");
        assert_eq!(discontinued.status, ProductStatus::Discontinued);

        let low = list_low_stock_products(&pool).await.expect("low stock");
        assert!(!low.iter().any(|p| p.id == product.id));

        let err = adjust_stock(
            &pool,
            &actor,
            AdjustStockRequest {
                product_id: product.id,
                movement_type: MovementType::Restock,
                delta_qty: 5,
                reason: None,
            },
        )
        .await
        .expect_err("must block adjusting discontinued product");
        assert!(matches!(err, AppError::Conflict { .. }));

        let restored = restore_product(&pool, &actor, i64::from(product.id))
            .await
            .expect("restore");
        assert_eq!(restored.status, ProductStatus::LowStock);
    }

    #[tokio::test]
    async fn dynamic_categories_aggregate_custom_inactive_and_uncategorized() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin_user(&pool).await;

        let custom = create_category(
            &pool,
            &actor,
            CreateCategoryRequest {
                code: "scent booster".to_string(),
                display_name: "Scent Boosters".to_string(),
            },
        )
        .await
        .expect("create category");
        assert_eq!(custom.code, "SCENT_BOOSTER");

        create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Fresh Beads".to_string(),
                addon_code: None,
                category_id: Some(custom.id),
                supplier_id: None,
                cost_centavos: 100,
                unit_price_centavos: 200,
                quantity: 7,
                reorder_threshold: 2,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .expect("create custom product");

        create_product(
            &pool,
            &actor,
            CreateProductRequest {
                product_name: "Loose Plastic Bags".to_string(),
                addon_code: None,
                category_id: None,
                supplier_id: None,
                cost_centavos: 50,
                unit_price_centavos: 100,
                quantity: 12,
                reorder_threshold: 5,
                track_stock: true,
                is_addon: false,
            },
        )
        .await
        .expect("create uncategorized product");

        let summary = get_inventory_summary(&pool).await.expect("summary");
        let booster = summary
            .categories
            .iter()
            .find(|c| c.code == "SCENT_BOOSTER")
            .expect("custom category in summary");
        assert_eq!(booster.total_qty, 7);

        let uncat = summary
            .categories
            .iter()
            .find(|c| c.code == "UNCATEGORIZED")
            .expect("uncategorized bucket in summary");
        assert_eq!(uncat.total_qty, 12);

        // Deactivating a category that still has stock keeps it visible in summary
        update_category(
            &pool,
            &actor,
            crate::models::master_data::UpdateCategoryRequest {
                id: custom.id,
                display_name: "Scent Boosters".to_string(),
                is_active: false,
            },
        )
        .await
        .expect("deactivate category");
        let after = get_inventory_summary(&pool).await.expect("summary after");
        assert!(after.categories.iter().any(|c| c.code == "SCENT_BOOSTER"));
    }

    #[tokio::test]
    async fn rbac_denies_cashier_inventory_access() {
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

        for action in [
            PermissionAction::View,
            PermissionAction::Edit,
            PermissionAction::Delete,
        ] {
            let err =
                auth_service::require_module_action(&state, PermissionModule::Inventory, action)
                    .await
                    .expect_err("cashier must be denied INVENTORY");
            assert!(matches!(err, AppError::Forbidden));
        }
    }
}
