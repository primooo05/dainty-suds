use tauri::State;

use crate::{db, error::ErrorDto, models::health::DbHealthResponse, state::AppState};

/// Phase 0 health-check command verifying SQLite connectivity, PRAGMAs, and migrations.
/// Intentionally unauthenticated so boot checks work before Phase 1 login exists.
#[tauri::command]
pub async fn ping_db(state: State<'_, AppState>) -> Result<DbHealthResponse, ErrorDto> {
    db::ping_db(&state.pool, &state.config.app_version)
        .await
        .map_err(Into::into)
}
