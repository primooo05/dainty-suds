use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::master_data::{ServiceRow, UpdateServiceRequest};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    service_repo,
};
use crate::services::validation::{clean_optional, validate_non_negative, validate_required};

pub async fn list_services(pool: &SqlitePool) -> Result<Vec<ServiceRow>, AppError> {
    service_repo::list_services(pool).await
}

pub async fn update_service(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateServiceRequest,
) -> Result<ServiceRow, AppError> {
    let id = i64::from(req.id);
    let display_name = validate_required(
        "display_name",
        &req.display_name,
        "Service display name is required.",
    )?;
    let description = clean_optional(req.description.as_deref());
    validate_non_negative(
        "unit_price_centavos",
        req.unit_price_centavos,
        "Service price cannot be negative.",
    )?;

    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let updated = service_repo::update_service(
        &mut *tx,
        id,
        &display_name,
        description.as_deref(),
        i64::from(req.unit_price_centavos),
        req.is_active,
    )
    .await?;
    if !updated {
        return Err(AppError::NotFound {
            entity: "Service".to_string(),
        });
    }

    let details = format!(
        "Updated service '{}' (price_centavos={}, active={})",
        display_name, req.unit_price_centavos, req.is_active
    );
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "SERVICE_UPDATED",
            target_entity: Some("services"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await?;
    tx.commit().await?;

    service_repo::find_service_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Service".to_string(),
        })
}
