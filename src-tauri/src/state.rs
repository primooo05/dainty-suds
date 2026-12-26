use std::path::PathBuf;

use sqlx::SqlitePool;
use tokio::sync::RwLock;

use crate::models::auth::Session;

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
}

impl AppState {
    pub fn new(pool: SqlitePool, config: AppConfig) -> Self {
        Self {
            pool,
            session: RwLock::new(None),
            config,
        }
    }
}
