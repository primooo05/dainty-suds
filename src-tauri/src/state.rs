use std::collections::HashMap;
use std::path::PathBuf;

use sqlx::SqlitePool;
use tokio::sync::{OnceCell, RwLock};

use crate::models::auth::{Role, RolePermissionRow, Session};

/// Runtime configuration loaded once at startup.
/// Never log or serialize secret values.
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub db_path: PathBuf,
    pub app_version: String,
}

/// Shared backend state managed by Tauri.
pub struct AppState {
    pub pool: SqlitePool,
    pub session: RwLock<Option<Session>>,
    pub config: AppConfig,
    /// Cached `role_permissions` loaded once on first RBAC check.
    /// Invalidate/replace this cache if runtime role-permission editing is ever added.
    pub role_permissions_cache: OnceCell<HashMap<Role, Vec<RolePermissionRow>>>,
}

impl AppState {
    pub fn new(pool: SqlitePool, config: AppConfig) -> Self {
        Self {
            pool,
            session: RwLock::new(None),
            config,
            role_permissions_cache: OnceCell::new(),
        }
    }
}
