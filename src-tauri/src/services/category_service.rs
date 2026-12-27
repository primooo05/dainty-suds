use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::master_data::{CategoryRow, CreateCategoryRequest, UpdateCategoryRequest};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    category_repo,
};
use crate::services::validation::validate_required;

pub async fn list_categories(
    pool: &SqlitePool,
    include_inactive: bool,
) -> Result<Vec<CategoryRow>, AppError> {
    category_repo::list_categories(pool, include_inactive).await
}

pub async fn create_category(
    pool: &SqlitePool,
    actor: &Session,
    req: CreateCategoryRequest,
) -> Result<CategoryRow, AppError> {
    let display_name = validate_required(
        "display_name",
        &req.display_name,
        "Category name is required.",
    )?;
    let raw_code = validate_required("code", &req.code, "Category code is required.")?;
    let code = normalize_code(&raw_code)?;

    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let id = category_repo::insert_category(&mut *tx, &code, &display_name).await?;

    let details = format!("Created product category '{display_name}' ({code})");
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "CATEGORY_CREATED",
            target_entity: Some("product_categories"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await?;
    tx.commit().await?;

    category_repo::find_category_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Category".to_string(),
        })
}

pub async fn update_category(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateCategoryRequest,
) -> Result<CategoryRow, AppError> {
    let id = i64::from(req.id);
    let display_name = validate_required(
        "display_name",
        &req.display_name,
        "Category name is required.",
    )?;

    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;
    let updated =
        category_repo::update_category(&mut *tx, id, &display_name, req.is_active).await?;
    if !updated {
        return Err(AppError::NotFound {
            entity: "Category".to_string(),
        });
    }

    let details = format!(
        "Updated product category '{display_name}' (active={})",
        req.is_active
    );
    audit_log_repo::insert_audit_log_exec(
        &mut *tx,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "INVENTORY",
            action: "CATEGORY_UPDATED",
            target_entity: Some("product_categories"),
            target_id: Some(id),
            details: Some(&details),
        },
    )
    .await?;
    tx.commit().await?;

    category_repo::find_category_by_id(pool, id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Category".to_string(),
        })
}

fn normalize_code(raw: &str) -> Result<String, AppError> {
    let normalized: String = raw
        .trim()
        .to_uppercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    let collapsed = normalized
        .split('_')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("_");
    if collapsed.is_empty() || collapsed == "UNCATEGORIZED" {
        return Err(AppError::Validation {
            field: "code".to_string(),
            message: "Please enter a valid unique category code.".to_string(),
        });
    }
    Ok(collapsed)
}
