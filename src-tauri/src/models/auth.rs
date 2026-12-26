use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Role {
    Admin,
    Cashier,
}

/// Authenticated session stored strictly inside Rust `AppState`.
/// Never accept authoritative user_id or role from the frontend.
#[derive(Debug, Clone, Serialize, Type)]
pub struct Session {
    pub user_id: i64,
    pub email: String,
    pub display_name: String,
    pub role: Role,
    pub issued_at: String,
}
