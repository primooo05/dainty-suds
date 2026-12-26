use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::{
    ChangePasswordRequest, CreateUserRequest, Role, UpdateUserRequest, UserRow,
};
use crate::services::auth_service;
use crate::state::AppState;

/// Lists all user accounts (ADMIN only).
#[tauri::command]
pub async fn list_users(state: State<'_, AppState>) -> Result<Vec<UserRow>, ErrorDto> {
    auth_service::require_role(&state, Role::Admin).await?;
    auth_service::list_users(&state.pool)
        .await
        .map_err(Into::into)
}

/// Creates a new user account (ADMIN only).
#[tauri::command]
pub async fn create_user(
    state: State<'_, AppState>,
    request: CreateUserRequest,
) -> Result<UserRow, ErrorDto> {
    let actor = auth_service::require_role(&state, Role::Admin).await?;
    auth_service::create_user(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

/// Updates an existing user's profile and role (ADMIN only).
#[tauri::command]
pub async fn update_user(
    state: State<'_, AppState>,
    request: UpdateUserRequest,
) -> Result<UserRow, ErrorDto> {
    let actor = auth_service::require_role(&state, Role::Admin).await?;
    auth_service::update_user(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

/// Changes a user's password (self with current password, or ADMIN reset).
#[tauri::command]
pub async fn change_password(
    state: State<'_, AppState>,
    request: ChangePasswordRequest,
) -> Result<(), ErrorDto> {
    let actor = auth_service::require_session(&state).await?;
    auth_service::change_password(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

/// Soft-activates or soft-deactivates a user account (ADMIN only).
#[tauri::command]
pub async fn set_user_active(
    state: State<'_, AppState>,
    user_id: i32,
    is_active: bool,
) -> Result<UserRow, ErrorDto> {
    let actor = auth_service::require_role(&state, Role::Admin).await?;
    auth_service::set_user_active(&state.pool, &actor, i64::from(user_id), is_active)
        .await
        .map_err(Into::into)
}
