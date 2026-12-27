use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::master_data::{CreateSupplierRequest, SupplierRow, UpdateSupplierRequest};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    supplier_repo,
};
use crate::services::validation::{
    clean_optional, validate_optional_email, validate_optional_phone, validate_required,
};

pub async fn list_suppliers(pool: &SqlitePool) -> Result<Vec<SupplierRow>, AppError> {
    supplier_repo::list_suppliers(pool).await
}

pub async fn create_supplier(
    pool: &SqlitePool,
    actor: &Session,
    req: CreateSupplierRequest,
) -> Result<SupplierRow, AppError> {
    let name = validate_required("name", &req.name, "Supplier name is required.")?;
    let phone = validate_optional_phone(req.phone_number.as_deref(), false)?;
    let email = validate_optional_email(req.email.as_deref())?;
    let address = clean_optional(req.address.as_deref());

    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let id = supplier_repo::insert_supplier(
        &mut *tx,
        &name,
        phone.as_deref(),
        email.as_deref(),
        address.as_deref(),
    )
    .await?;

    let details = format!("Created supplier '{name}'");
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "SUPPLIER_CREATED",
            target_entity: Some("suppliers"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await?;
    tx.commit().await?;

    supplier_repo::find_supplier_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Supplier".to_string(),
        })
}

pub async fn update_supplier(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateSupplierRequest,
) -> Result<SupplierRow, AppError> {
    let id = i64::from(req.id);
    let name = validate_required("name", &req.name, "Supplier name is required.")?;
    let phone = validate_optional_phone(req.phone_number.as_deref(), false)?;
    let email = validate_optional_email(req.email.as_deref())?;
    let address = clean_optional(req.address.as_deref());

    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let updated = supplier_repo::update_supplier(
        &mut *tx,
        id,
        &name,
        phone.as_deref(),
        email.as_deref(),
        address.as_deref(),
        req.is_active,
    )
    .await?;
    if !updated {
        return Err(AppError::NotFound {
            entity: "Supplier".to_string(),
        });
    }

    let details = format!("Updated supplier '{name}' (active={})", req.is_active);
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "SUPPLIER_UPDATED",
            target_entity: Some("suppliers"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await?;
    tx.commit().await?;

    supplier_repo::find_supplier_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Supplier".to_string(),
        })
}
