use tauri::State;

use crate::error::ErrorDto;
use crate::models::analytics::{
    AuditLogFilter, HistorySummary, PageResponse, SmsLogFilter, SmsLogRow, SmsStats,
    TransactionFilter, TransactionHistoryRow, TransactionStats,
};
use crate::models::auth::{AuditLogRow, PermissionModule};
use crate::services::auth_service::{self, PermissionAction};
use crate::services::history_service;
use crate::state::AppState;

#[tauri::command]
pub async fn get_history_summary(state: State<'_, AppState>) -> Result<HistorySummary, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::History, PermissionAction::View)
        .await?;
    history_service::get_history_summary(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn list_transactions(
    state: State<'_, AppState>,
    filter: TransactionFilter,
    page: i32,
    page_size: i32,
) -> Result<PageResponse<TransactionHistoryRow>, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::History, PermissionAction::View)
        .await?;
    history_service::list_transactions(&state.pool, filter, page, page_size)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_transaction_stats(
    state: State<'_, AppState>,
    filter: TransactionFilter,
) -> Result<TransactionStats, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::History, PermissionAction::View)
        .await?;
    history_service::get_transaction_stats(&state.pool, filter)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn list_audit_logs(
    state: State<'_, AppState>,
    filter: AuditLogFilter,
    page: i32,
    page_size: i32,
) -> Result<PageResponse<AuditLogRow>, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::History, PermissionAction::View)
        .await?;
    history_service::list_audit_logs(&state.pool, filter, page, page_size)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn list_sms_logs(
    state: State<'_, AppState>,
    filter: SmsLogFilter,
    page: i32,
    page_size: i32,
) -> Result<PageResponse<SmsLogRow>, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::History, PermissionAction::View)
        .await?;
    history_service::list_sms_logs(&state.pool, filter, page, page_size)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_sms_stats(
    state: State<'_, AppState>,
    filter: SmsLogFilter,
) -> Result<SmsStats, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::History, PermissionAction::View)
        .await?;
    history_service::get_sms_stats(&state.pool, filter)
        .await
        .map_err(Into::into)
}
