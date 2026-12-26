use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum Role {
    Admin,
    Cashier,
}

impl Role {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Admin => "ADMIN",
            Self::Cashier => "CASHIER",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "ADMIN" => Some(Self::Admin),
            "CASHIER" => Some(Self::Cashier),
            _ => None,
        }
    }
}

/// Seeded module permissions matching `permissions.module_name` in `0003_seed.sql`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PermissionModule {
    Dashboard,
    Cashier,
    Customers,
    Tracking,
    Inventory,
    History,
    Settings,
}

impl PermissionModule {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Dashboard => "DASHBOARD",
            Self::Cashier => "CASHIER",
            Self::Customers => "CUSTOMERS",
            Self::Tracking => "TRACKING",
            Self::Inventory => "INVENTORY",
            Self::History => "HISTORY",
            Self::Settings => "SETTINGS",
        }
    }
}

/// Authenticated session stored strictly inside Rust `AppState`.
/// Never accept authoritative user_id or role from the frontend.
#[derive(Debug, Clone, Serialize, Type)]
pub struct Session {
    pub user_id: i32,
    pub email: String,
    pub display_name: String,
    pub role: Role,
    pub issued_at: String,
}

/// Internal DB row including password hash. Never expose over IPC.
#[derive(Debug, Clone)]
pub struct UserAuthRecord {
    pub id: i64,
    pub email: String,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub password_hash: String,
    pub role_name: String,
    pub is_active: bool,
}

/// Public user projection safe to return to the frontend.
#[derive(Debug, Clone, Serialize, Type)]
pub struct UserRow {
    pub id: i32,
    pub email: String,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub role: Role,
    pub is_active: bool,
    pub last_login_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct RoleRow {
    pub id: i32,
    pub name: Role,
    pub description: Option<String>,
}

#[derive(Debug, Clone)]
pub struct RolePermissionRow {
    pub module_name: String,
    pub can_view: bool,
    pub can_edit: bool,
    pub can_delete: bool,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct SetupAdminRequest {
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CreateUserRequest {
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub role: Role,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateUserRequest {
    pub id: i32,
    pub email: String,
    pub first_name: String,
    pub last_name: String,
    pub role: Role,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct ChangePasswordRequest {
    pub user_id: i32,
    pub current_password: Option<String>,
    pub new_password: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct AuditLogRow {
    pub id: i32,
    pub actor_user_id: Option<i32>,
    pub actor_name: String,
    pub actor_role: String,
    pub category: String,
    pub action: String,
    pub target_entity: Option<String>,
    pub target_id: Option<i32>,
    pub details: Option<String>,
    pub created_at: String,
}
