use std::path::{Path, PathBuf};

use sqlx::SqlitePool;

use crate::error::AppError;
use crate::infra::email::{EmailGateway, SmtpConfig, SmtpEmailGateway};
use crate::infra::receipt::{render_receipt_html, save_receipt_html};
use crate::models::integrations::ReceiptExportResult;
use crate::repositories::receipt_repo;
use crate::services::validation::validate_email;

pub fn default_receipts_dir(db_path: &Path) -> PathBuf {
    db_path
        .parent()
        .map(|p| p.join("receipts"))
        .unwrap_or_else(|| PathBuf::from("receipts"))
}

pub async fn export_order_receipt(
    pool: &SqlitePool,
    db_path: &Path,
    order_id: i32,
) -> Result<ReceiptExportResult, AppError> {
    let oid = i64::from(order_id);
    let data = receipt_repo::load_receipt_data(pool, oid)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Order".to_string(),
        })?;

    let html = render_receipt_html(&data);
    let dir = default_receipts_dir(db_path);
    let saved = save_receipt_html(&dir, oid, &html).map_err(AppError::Internal)?;

    Ok(ReceiptExportResult {
        order_id,
        html,
        saved_path: saved.to_string_lossy().to_string(),
    })
}

pub async fn email_order_receipt(
    pool: &SqlitePool,
    order_id: i32,
    recipient_override: Option<&str>,
) -> Result<(), AppError> {
    let oid = i64::from(order_id);
    let data = receipt_repo::load_receipt_data(pool, oid)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Order".to_string(),
        })?;

    let raw_recipient = recipient_override
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or(data.customer_email.as_deref())
        .ok_or_else(|| AppError::Validation {
            field: "email".to_string(),
            message: "No email address found for this order.".to_string(),
        })?;

    let to_email = validate_email(raw_recipient)?;

    let smtp_config = match SmtpConfig::from_env_and_keyring() {
        Some(Ok(cfg)) => cfg,
        Some(Err(err)) => {
            return Err(AppError::ExternalService {
                service: "SMTP Email".to_string(),
                message: err,
            });
        }
        None => {
            return Err(AppError::ExternalService {
                service: "SMTP Email".to_string(),
                message: "SMTP_HOST is not configured.".to_string(),
            });
        }
    };

    let html = render_receipt_html(&data);
    let subject = format!("Dainty Suds Receipt #{oid}");
    let gateway = SmtpEmailGateway::new(smtp_config);

    gateway
        .send_html(&to_email, &subject, &html)
        .await
        .map_err(|err| AppError::ExternalService {
            service: "SMTP Email".to_string(),
            message: err,
        })
}
