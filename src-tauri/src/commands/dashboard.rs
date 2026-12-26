use tauri::State;

use crate::error::ErrorDto;
use crate::models::analytics::{
    DashboardSummary, ForecastResult, ForecastTarget, RevenueGranularity,
};
use crate::models::auth::PermissionModule;
use crate::services::auth_service::{self, PermissionAction};
use crate::services::dashboard_service;
use crate::state::AppState;

#[tauri::command]
pub async fn get_dashboard_summary(
    state: State<'_, AppState>,
    granularity: RevenueGranularity,
) -> Result<DashboardSummary, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Dashboard,
        PermissionAction::View,
    )
    .await?;
    dashboard_service::get_dashboard_summary(&state.pool, granularity)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_dashboard_forecast(
    state: State<'_, AppState>,
    target: ForecastTarget,
    granularity: RevenueGranularity,
) -> Result<ForecastResult, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Dashboard,
        PermissionAction::View,
    )
    .await?;
    dashboard_service::get_dashboard_forecast(&state.pool, target, granularity)
        .await
        .map_err(Into::into)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::error::AppError;
    use crate::models::auth::{Role, Session};
    use crate::state::AppConfig;
    use std::path::PathBuf;

    fn test_state(pool: sqlx::SqlitePool) -> AppState {
        AppState::new(
            pool,
            AppConfig {
                db_path: PathBuf::from(":memory:"),
                app_version: "0.1.0".to_string(),
            },
        )
    }

    #[tokio::test]
    async fn dashboard_and_history_rbac_reject_unauth_and_cashier() {
        let pool = init_in_memory_pool().await.expect("pool init");
        let state = test_state(pool);

        // Unauthenticated -> Unauthorized
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::Dashboard,
                PermissionAction::View
            )
            .await,
            Err(AppError::Unauthorized)
        ));
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::History,
                PermissionAction::View
            )
            .await,
            Err(AppError::Unauthorized)
        ));

        // CASHIER -> Forbidden
        *state.session.write().await = Some(Session {
            user_id: 2,
            email: "cashier@local".to_string(),
            display_name: "Cashier".to_string(),
            role: Role::Cashier,
            issued_at: "2026-12-27T00:00:00.000Z".to_string(),
        });
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::Dashboard,
                PermissionAction::View
            )
            .await,
            Err(AppError::Forbidden)
        ));
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::History,
                PermissionAction::View
            )
            .await,
            Err(AppError::Forbidden)
        ));

        // ADMIN -> Allowed
        *state.session.write().await = Some(Session {
            user_id: 1,
            email: "admin@local".to_string(),
            display_name: "Admin".to_string(),
            role: Role::Admin,
            issued_at: "2026-12-27T00:00:00.000Z".to_string(),
        });
        assert!(auth_service::require_module_action(
            &state,
            PermissionModule::Dashboard,
            PermissionAction::View
        )
        .await
        .is_ok());
        assert!(auth_service::require_module_action(
            &state,
            PermissionModule::History,
            PermissionAction::View
        )
        .await
        .is_ok());
    }
}
