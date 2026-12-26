use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::PermissionModule;
use crate::models::master_data::{
    AdjustLoyaltyRequest, CreateCustomerRequest, CustomerRow, CustomerStatus, CustomerSummary,
    LoyaltyLedgerRow, UpdateCustomerRequest,
};
use crate::services::auth_service::{self, PermissionAction};
use crate::services::customer_service;
use crate::state::AppState;

#[tauri::command]
pub async fn list_customers(state: State<'_, AppState>) -> Result<Vec<CustomerRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::View,
    )
    .await?;
    customer_service::list_customers(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_customer_summary(state: State<'_, AppState>) -> Result<CustomerSummary, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::View,
    )
    .await?;
    customer_service::get_customer_summary(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn create_customer(
    state: State<'_, AppState>,
    request: CreateCustomerRequest,
) -> Result<CustomerRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::Edit,
    )
    .await?;
    customer_service::create_customer(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn update_customer(
    state: State<'_, AppState>,
    request: UpdateCustomerRequest,
) -> Result<CustomerRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::Edit,
    )
    .await?;
    customer_service::update_customer(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn set_customer_status(
    state: State<'_, AppState>,
    customer_id: i32,
    status: CustomerStatus,
) -> Result<CustomerRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::Delete,
    )
    .await?;
    customer_service::set_customer_status(&state.pool, &actor, i64::from(customer_id), status)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn adjust_loyalty_points(
    state: State<'_, AppState>,
    request: AdjustLoyaltyRequest,
) -> Result<CustomerRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::Delete,
    )
    .await?;
    customer_service::adjust_loyalty_points(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn list_loyalty_ledger(
    state: State<'_, AppState>,
    customer_id: i32,
    limit: Option<i32>,
) -> Result<Vec<LoyaltyLedgerRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Customers,
        PermissionAction::View,
    )
    .await?;
    customer_service::list_loyalty_ledger(&state.pool, i64::from(customer_id), limit)
        .await
        .map_err(Into::into)
}
