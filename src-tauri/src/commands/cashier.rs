use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::PermissionModule;
use crate::models::master_data::CustomerRow;
use crate::models::orders::{
    CashierCatalog, CreateOrderRequest, CreatedOrder, OrderQuote, OrderQuoteRequest,
};
use crate::services::auth_service::{self, PermissionAction};
use crate::services::order_service;
use crate::state::AppState;

#[tauri::command]
pub async fn get_cashier_catalog(state: State<'_, AppState>) -> Result<CashierCatalog, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::Cashier, PermissionAction::View)
        .await?;
    order_service::get_cashier_catalog(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn find_customer_by_phone(
    state: State<'_, AppState>,
    phone_number: String,
) -> Result<Option<CustomerRow>, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::Cashier, PermissionAction::View)
        .await?;
    order_service::find_customer_by_phone(&state.pool, &phone_number)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn calculate_order_quote(
    state: State<'_, AppState>,
    request: OrderQuoteRequest,
) -> Result<OrderQuote, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::Cashier, PermissionAction::View)
        .await?;
    order_service::calculate_order_quote(&state.pool, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn create_order(
    state: State<'_, AppState>,
    request: CreateOrderRequest,
) -> Result<CreatedOrder, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Cashier,
        PermissionAction::Edit,
    )
    .await?;
    order_service::create_order(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}
