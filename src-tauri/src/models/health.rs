use serde::Serialize;
use specta::Type;

/// Safe database health-check summary exposed by `ping_db`.
/// Deliberately omits the filesystem path to avoid leaking local user directories.
#[derive(Debug, Clone, Serialize, Type)]
pub struct DbHealthResponse {
    pub status: String,
    pub app_version: String,
    pub foreign_keys_enabled: bool,
    pub journal_mode: String,
    pub table_count: u32,
    pub migration_count: u32,
    pub role_count: u32,
    pub service_count: u32,
    pub addon_count: u32,
}
