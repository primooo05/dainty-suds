use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::{PermissionModule, Role};
use crate::models::integrations::{
    BackupHistoryRow, BackupSettingsRow, ReceiptExportResult, SendSmsRequest, SendSmsResult,
    SmsGatewayStatus, UpdateBackupSettingsRequest,
};
use crate::services::auth_service::{self, PermissionAction};
use crate::services::{backup_service, receipt_service, sms_service};
use crate::state::AppState;

/// Returns backup configuration (ADMIN only).
#[tauri::command]
pub async fn get_backup_settings(
    state: State<'_, AppState>,
) -> Result<BackupSettingsRow, ErrorDto> {
    auth_service::require_role(&state, Role::Admin).await?;
    backup_service::get_or_init_settings(&state.pool, &state.config.db_path)
        .await
        .map_err(Into::into)
}

/// Updates backup configuration (ADMIN only).
#[tauri::command]
pub async fn update_backup_settings(
    state: State<'_, AppState>,
    request: UpdateBackupSettingsRequest,
) -> Result<BackupSettingsRow, ErrorDto> {
    let actor = auth_service::require_role(&state, Role::Admin).await?;
    backup_service::update_settings(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

/// Runs an immediate verified SQLite `VACUUM INTO` backup (ADMIN only).
/// Uses `backup_location` when provided so users can back up without saving settings first.
#[tauri::command]
pub async fn run_backup_now(
    state: State<'_, AppState>,
    backup_location: Option<String>,
) -> Result<BackupHistoryRow, ErrorDto> {
    let actor = auth_service::require_role(&state, Role::Admin).await?;
    backup_service::run_manual_backup(
        &state.pool,
        &state.config.db_path,
        &actor,
        backup_location.as_deref(),
    )
    .await
    .map_err(Into::into)
}

/// Lists recent backup history rows (ADMIN only).
#[tauri::command]
pub async fn list_backup_history(
    state: State<'_, AppState>,
    limit: Option<i32>,
) -> Result<Vec<BackupHistoryRow>, ErrorDto> {
    auth_service::require_role(&state, Role::Admin).await?;
    backup_service::list_history(&state.pool, limit)
        .await
        .map_err(Into::into)
}

/// Checks Termux SMS gateway connectivity (ADMIN only).
#[tauri::command]
pub async fn check_sms_gateway(state: State<'_, AppState>) -> Result<SmsGatewayStatus, ErrorDto> {
    auth_service::require_role(&state, Role::Admin).await?;
    Ok(sms_service::check_gateway_status().await)
}

/// Manually sends an SMS via Termux gateway and records it in `sms_logs`.
#[tauri::command]
pub async fn send_sms(
    state: State<'_, AppState>,
    request: SendSmsRequest,
) -> Result<SendSmsResult, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Tracking,
        PermissionAction::Edit,
    )
    .await?;

    let configured_gw = match crate::infra::sms::TermuxSmsGateway::from_env_and_keyring() {
        Some(Ok(gw)) => Some(gw),
        Some(Err(err)) => {
            return Ok(SendSmsResult {
                sent: false,
                reference_id: None,
                error_message: Some(err),
            });
        }
        None => None,
    };

    let gw_ref = configured_gw
        .as_ref()
        .map(|g| g as &dyn crate::infra::sms::SmsGateway);

    sms_service::send_and_log_sms(
        &state.pool,
        gw_ref,
        request.order_id.map(i64::from),
        &request.phone_number,
        &request.message,
        request
            .sms_type
            .as_deref()
            .unwrap_or("CUSTOM_NOTIFICATION"),
        Some(i64::from(actor.user_id)),
    )
    .await
    .map_err(Into::into)
}

/// Renders and saves an XSS-safe HTML receipt for an order.
#[tauri::command]
pub async fn export_order_receipt(
    state: State<'_, AppState>,
    order_id: i32,
) -> Result<ReceiptExportResult, ErrorDto> {
    auth_service::require_session(&state).await?;
    receipt_service::export_order_receipt(&state.pool, &state.config.db_path, order_id)
        .await
        .map_err(Into::into)
}

/// Sends an HTML receipt email for an order via SMTP (OS keyring / env secrets).
#[tauri::command]
pub async fn email_order_receipt(
    state: State<'_, AppState>,
    order_id: i32,
    recipient_email: Option<String>,
) -> Result<(), ErrorDto> {
    auth_service::require_session(&state).await?;
    receipt_service::email_order_receipt(&state.pool, order_id, recipient_email.as_deref())
        .await
        .map_err(Into::into)
}
