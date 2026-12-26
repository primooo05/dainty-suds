use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::{LoginRequest, Session, SetupAdminRequest};
use crate::services::auth_service;
use crate::state::AppState;

/// Returns true when no accounts exist yet so the UI can show first-run admin setup.
#[tauri::command]
pub async fn needs_initial_setup(state: State<'_, AppState>) -> Result<bool, ErrorDto> {
    auth_service::needs_initial_setup(&state.pool)
        .await
        .map_err(Into::into)
}

/// Creates the initial administrator account (only allowed when `users` table is empty)
/// and starts an authenticated session.
#[tauri::command]
pub async fn setup_initial_admin(
    state: State<'_, AppState>,
    request: SetupAdminRequest,
) -> Result<Session, ErrorDto> {
    let session = auth_service::setup_initial_admin(&state.pool, request).await?;
    let mut guard = state.session.write().await;
    *guard = Some(session.clone());
    Ok(session)
}

/// Authenticates a user with Argon2id and stores the session inside Rust `AppState`.
#[tauri::command]
pub async fn login(
    state: State<'_, AppState>,
    request: LoginRequest,
) -> Result<Session, ErrorDto> {
    let session = auth_service::login(&state.pool, request).await?;
    let mut guard = state.session.write().await;
    *guard = Some(session.clone());
    Ok(session)
}

/// Clears the current server-side session and records a logout audit event.
#[tauri::command]
pub async fn logout(state: State<'_, AppState>) -> Result<(), ErrorDto> {
    let session = {
        let mut guard = state.session.write().await;
        guard.take()
    };
    if let Some(s) = session {
        auth_service::record_logout(&state.pool, &s).await;
    }
    Ok(())
}

/// Returns the current authenticated session from Rust `AppState`, or `null`.
#[tauri::command]
pub async fn get_current_session(state: State<'_, AppState>) -> Result<Option<Session>, ErrorDto> {
    let guard = state.session.read().await;
    Ok(guard.clone())
}
