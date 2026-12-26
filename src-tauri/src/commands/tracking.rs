use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::PermissionModule;
use crate::models::orders::{TrackedOrderRow, TrackingHistoryRow, UpdateOrderStatusRequest};
use crate::services::auth_service::{self, PermissionAction};
use crate::services::tracking_service;
use crate::state::AppState;

#[tauri::command]
pub async fn list_tracked_orders(
    state: State<'_, AppState>,
    include_completed: bool,
    completed_limit: Option<i32>,
) -> Result<Vec<TrackedOrderRow>, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::Tracking, PermissionAction::View)
        .await?;
    tracking_service::list_tracked_orders(&state.pool, include_completed, completed_limit)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_tracking_history(
    state: State<'_, AppState>,
    order_id: i32,
) -> Result<Vec<TrackingHistoryRow>, ErrorDto> {
    auth_service::require_module_action(&state, PermissionModule::Tracking, PermissionAction::View)
        .await?;
    tracking_service::get_tracking_history(&state.pool, order_id)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn update_order_status(
    state: State<'_, AppState>,
    request: UpdateOrderStatusRequest,
) -> Result<TrackedOrderRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Tracking,
        PermissionAction::Edit,
    )
    .await?;
    tracking_service::update_order_status(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}
