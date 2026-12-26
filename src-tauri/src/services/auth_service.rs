use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use rand_core::OsRng;
use sqlx::SqlitePool;

use crate::error::AppError;
use crate::models::auth::{
    ChangePasswordRequest, CreateUserRequest, LoginRequest, PermissionModule, Role, Session,
    SetupAdminRequest, UpdateUserRequest, UserRow,
};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    role_repo, user_repo,
};
use crate::state::AppState;

const MIN_PASSWORD_LEN: usize = 8;

/// Returns true when no user accounts exist yet (first-run bootstrap).
pub async fn needs_initial_setup(pool: &SqlitePool) -> Result<bool, AppError> {
    Ok(user_repo::count_users(pool).await? == 0)
}

/// Creates the first ADMIN account when the database has zero users.
/// Rejects repeat calls once any user exists.
pub async fn setup_initial_admin(
    pool: &SqlitePool,
    req: SetupAdminRequest,
) -> Result<Session, AppError> {
    if user_repo::count_users(pool).await? > 0 {
        return Err(AppError::Conflict {
            message: "Initial admin setup has already been completed.".to_string(),
        });
    }

    let email = validate_email(&req.email)?;
    let first_name = validate_name("first_name", &req.first_name)?;
    let last_name = validate_name("last_name", &req.last_name)?;
    validate_password("password", &req.password)?;

    let password_hash = hash_password(&req.password)?;
    let role_id = role_repo::get_role_id_by_name(pool, Role::Admin).await?;
    let user_id =
        user_repo::create_user(pool, &email, &first_name, &last_name, &password_hash, role_id)
            .await?;
    let issued_at = user_repo::update_last_login_at(pool, user_id).await?;
    let display_name = format_display_name(Some(&first_name), Some(&last_name), &email);

    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(user_id),
            actor_name: &display_name,
            actor_role: "SYSTEM",
            category: "ACCOUNT",
            action: "INITIAL_ADMIN_CREATED",
            target_entity: Some("users"),
            target_id: Some(user_id),
            details: Some("First-run administrator account created"),
        },
    )
    .await;

    Ok(Session {
        user_id: user_id as i32,
        email,
        display_name,
        role: Role::Admin,
        issued_at,
    })
}

/// Verifies credentials with Argon2id and returns a new server-side `Session`.
pub async fn login(pool: &SqlitePool, req: LoginRequest) -> Result<Session, AppError> {
    let email = validate_email(&req.email)?;
    if req.password.is_empty() {
        return Err(AppError::Validation {
            field: "password".to_string(),
            message: "Password is required.".to_string(),
        });
    }

    let Some(record) = user_repo::find_auth_by_email(pool, &email).await? else {
        log_failed_login(pool, None, &email, "SYSTEM", "Account not found").await;
        return Err(AppError::Validation {
            field: "credentials".to_string(),
            message: "Invalid email or password.".to_string(),
        });
    };

    let role = Role::from_db_str(&record.role_name).unwrap_or(Role::Cashier);
    let display_name = format_display_name(
        record.first_name.as_deref(),
        record.last_name.as_deref(),
        &record.email,
    );

    if !record.is_active {
        log_failed_login(
            pool,
            Some(record.id),
            &display_name,
            role.as_str(),
            "Account deactivated",
        )
        .await;
        return Err(AppError::Forbidden);
    }

    if !verify_password(&record.password_hash, &req.password) {
        log_failed_login(
            pool,
            Some(record.id),
            &display_name,
            role.as_str(),
            "Invalid password",
        )
        .await;
        return Err(AppError::Validation {
            field: "credentials".to_string(),
            message: "Invalid email or password.".to_string(),
        });
    }

    let issued_at = user_repo::update_last_login_at(pool, record.id).await?;

    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(record.id),
            actor_name: &display_name,
            actor_role: role.as_str(),
            category: "AUTH",
            action: "LOGIN_SUCCESS",
            target_entity: Some("users"),
            target_id: Some(record.id),
            details: None,
        },
    )
    .await;

    Ok(Session {
        user_id: record.id as i32,
        email: record.email,
        display_name,
        role,
        issued_at,
    })
}

pub async fn record_logout(pool: &SqlitePool, session: &Session) {
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(session.user_id)),
            actor_name: &session.display_name,
            actor_role: session.role.as_str(),
            category: "AUTH",
            action: "LOGOUT",
            target_entity: Some("users"),
            target_id: Some(i64::from(session.user_id)),
            details: None,
        },
    )
    .await;
}

/// Centralized RBAC guard: requires an authenticated server-side session.
pub async fn require_session(state: &AppState) -> Result<Session, AppError> {
    let guard = state.session.read().await;
    guard.clone().ok_or(AppError::Unauthorized)
}

/// Centralized RBAC guard: requires an authenticated session with the given role.
pub async fn require_role(state: &AppState, allowed: Role) -> Result<Session, AppError> {
    let session = require_session(state).await?;
    if session.role != allowed {
        return Err(AppError::Forbidden);
    }
    Ok(session)
}

/// Centralized RBAC guard: checks `role_permissions` in SQLite for view access.
pub async fn require_permission(
    state: &AppState,
    module: PermissionModule,
) -> Result<Session, AppError> {
    let session = require_session(state).await?;
    let perms = role_repo::list_role_permissions(&state.pool, session.role).await?;
    let allowed = perms
        .iter()
        .any(|p| p.module_name == module.as_str() && p.can_view);
    if !allowed {
        return Err(AppError::Forbidden);
    }
    Ok(session)
}

pub async fn list_users(pool: &SqlitePool) -> Result<Vec<UserRow>, AppError> {
    user_repo::list_users(pool).await
}

pub async fn create_user(
    pool: &SqlitePool,
    actor: &Session,
    req: CreateUserRequest,
) -> Result<UserRow, AppError> {
    let email = validate_email(&req.email)?;
    let first_name = validate_name("first_name", &req.first_name)?;
    let last_name = validate_name("last_name", &req.last_name)?;
    validate_password("password", &req.password)?;

    let password_hash = hash_password(&req.password)?;
    let role_id = role_repo::get_role_id_by_name(pool, req.role).await?;
    let user_id =
        user_repo::create_user(pool, &email, &first_name, &last_name, &password_hash, role_id)
            .await?;

    let details = format!("Created {} account for {}", req.role.as_str(), email);
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "ACCOUNT",
            action: "USER_CREATED",
            target_entity: Some("users"),
            target_id: Some(user_id),
            details: Some(&details),
        },
    )
    .await;

    user_repo::find_user_row_by_id(pool, user_id)
        .await?
        .ok_or_else(|| AppError::Internal("Created user could not be reloaded.".to_string()))
}

pub async fn update_user(
    pool: &SqlitePool,
    actor: &Session,
    req: UpdateUserRequest,
) -> Result<UserRow, AppError> {
    let email = validate_email(&req.email)?;
    let first_name = validate_name("first_name", &req.first_name)?;
    let last_name = validate_name("last_name", &req.last_name)?;

    let existing = user_repo::find_user_row_by_id(pool, i64::from(req.id))
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "User".to_string(),
        })?;

    if existing.role == Role::Admin && existing.is_active && req.role != Role::Admin {
        if actor.user_id == existing.id {
            return Err(AppError::Validation {
                field: "role".to_string(),
                message: "You cannot demote your own admin account.".to_string(),
            });
        }
        if user_repo::count_active_admins(pool).await? <= 1 {
            return Err(AppError::Conflict {
                message: "Cannot demote the last active administrator.".to_string(),
            });
        }
    }

    let role_id = role_repo::get_role_id_by_name(pool, req.role).await?;
    user_repo::update_user(pool, i64::from(req.id), &email, &first_name, &last_name, role_id)
        .await?;

    let details = format!("Updated account {} (role: {})", email, req.role.as_str());
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "ACCOUNT",
            action: "USER_UPDATED",
            target_entity: Some("users"),
            target_id: Some(i64::from(req.id)),
            details: Some(&details),
        },
    )
    .await;

    user_repo::find_user_row_by_id(pool, i64::from(req.id))
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "User".to_string(),
        })
}

pub async fn change_password(
    pool: &SqlitePool,
    actor: &Session,
    req: ChangePasswordRequest,
) -> Result<(), AppError> {
    validate_password("new_password", &req.new_password)?;

    let target = user_repo::find_auth_by_id(pool, i64::from(req.user_id))
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "User".to_string(),
        })?;

    // Non-admins can only change their own password; changing your own password requires current password.
    let is_self = actor.user_id == req.user_id;
    if !is_self && actor.role != Role::Admin {
        return Err(AppError::Forbidden);
    }

    if is_self {
        let current = req.current_password.as_deref().unwrap_or("");
        if current.is_empty() {
            return Err(AppError::Validation {
                field: "current_password".to_string(),
                message: "Current password is required.".to_string(),
            });
        }
        if !verify_password(&target.password_hash, current) {
            return Err(AppError::Validation {
                field: "current_password".to_string(),
                message: "Current password is incorrect.".to_string(),
            });
        }
    }

    let new_hash = hash_password(&req.new_password)?;
    user_repo::update_password_hash(pool, i64::from(req.user_id), &new_hash).await?;

    let details = if is_self {
        "User changed own password"
    } else {
        "Administrator reset user password"
    };
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "ACCOUNT",
            action: "PASSWORD_CHANGED",
            target_entity: Some("users"),
            target_id: Some(i64::from(req.user_id)),
            details: Some(details),
        },
    )
    .await;

    Ok(())
}

pub async fn set_user_active(
    pool: &SqlitePool,
    actor: &Session,
    user_id: i64,
    is_active: bool,
) -> Result<UserRow, AppError> {
    let target = user_repo::find_user_row_by_id(pool, user_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "User".to_string(),
        })?;

    if !is_active {
        if i64::from(actor.user_id) == user_id {
            return Err(AppError::Validation {
                field: "user_id".to_string(),
                message: "You cannot deactivate your own account.".to_string(),
            });
        }
        if target.role == Role::Admin
            && target.is_active
            && user_repo::count_active_admins(pool).await? <= 1
        {
            return Err(AppError::Conflict {
                message: "Cannot deactivate the last active administrator.".to_string(),
            });
        }
    }

    user_repo::set_user_active(pool, user_id, is_active).await?;

    let action = if is_active {
        "USER_ACTIVATED"
    } else {
        "USER_DEACTIVATED"
    };
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id: Some(i64::from(actor.user_id)),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "ACCOUNT",
            action,
            target_entity: Some("users"),
            target_id: Some(user_id),
            details: Some(&target.email),
        },
    )
    .await;

    user_repo::find_user_row_by_id(pool, user_id)
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "User".to_string(),
        })
}

pub fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))
}

pub fn verify_password(hash: &str, password: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

fn validate_email(raw: &str) -> Result<String, AppError> {
    let email = raw.trim().to_lowercase();
    if email.is_empty() || email.contains(char::is_whitespace) {
        return Err(AppError::Validation {
            field: "email".to_string(),
            message: "Please enter a valid email address.".to_string(),
        });
    }
    let Some((local, domain)) = email.split_once('@') else {
        return Err(AppError::Validation {
            field: "email".to_string(),
            message: "Please enter a valid email address.".to_string(),
        });
    };
    if local.is_empty() || !domain.contains('.') || domain.starts_with('.') || domain.ends_with('.')
    {
        return Err(AppError::Validation {
            field: "email".to_string(),
            message: "Please enter a valid email address.".to_string(),
        });
    }
    Ok(email)
}

fn validate_name(field: &str, raw: &str) -> Result<String, AppError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation {
            field: field.to_string(),
            message: "This field is required.".to_string(),
        });
    }
    Ok(trimmed.to_string())
}

fn validate_password(field: &str, password: &str) -> Result<(), AppError> {
    if password.len() < MIN_PASSWORD_LEN {
        return Err(AppError::Validation {
            field: field.to_string(),
            message: format!("Password must be at least {MIN_PASSWORD_LEN} characters."),
        });
    }
    Ok(())
}

fn format_display_name(first: Option<&str>, last: Option<&str>, email: &str) -> String {
    let parts: Vec<&str> = [first, last]
        .into_iter()
        .flatten()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect();
    if parts.is_empty() {
        email.to_string()
    } else {
        parts.join(" ")
    }
}

async fn log_failed_login(
    pool: &SqlitePool,
    actor_user_id: Option<i64>,
    actor_name: &str,
    actor_role: &str,
    reason: &str,
) {
    let _ = audit_log_repo::insert_audit_log(
        pool,
        NewAuditLog {
            actor_user_id,
            actor_name,
            actor_role,
            category: "AUTH",
            action: "LOGIN_FAILED",
            target_entity: Some("users"),
            target_id: actor_user_id,
            details: Some(reason),
        },
    )
    .await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::AppConfig;
    use std::path::PathBuf;

    async fn setup_test_pool() -> SqlitePool {
        let pool = sqlx::sqlite::SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("in-memory sqlite pool");
        sqlx::query("PRAGMA foreign_keys = ON;")
            .execute(&pool)
            .await
            .expect("enable foreign keys");
        sqlx::migrate!("./migrations")
            .run(&pool)
            .await
            .expect("run migrations");
        pool
    }

    fn admin_setup_req(email: &str, password: &str) -> SetupAdminRequest {
        SetupAdminRequest {
            email: email.to_string(),
            first_name: "Admin".to_string(),
            last_name: "User".to_string(),
            password: password.to_string(),
        }
    }

    #[tokio::test]
    async fn first_run_setup_works_once_and_rejects_repeat() {
        let pool = setup_test_pool().await;
        assert!(needs_initial_setup(&pool).await.unwrap());

        let session = setup_initial_admin(&pool, admin_setup_req("admin@dainty.test", "StrongPass1!"))
            .await
            .expect("initial admin setup should succeed");
        assert_eq!(session.role, Role::Admin);
        assert!(!needs_initial_setup(&pool).await.unwrap());

        let repeat = setup_initial_admin(&pool, admin_setup_req("other@dainty.test", "StrongPass1!"))
            .await;
        assert!(matches!(repeat, Err(AppError::Conflict { .. })));
    }

    #[tokio::test]
    async fn login_verifies_password_and_blocks_deactivated_user() {
        let pool = setup_test_pool().await;
        let admin = setup_initial_admin(&pool, admin_setup_req("admin@dainty.test", "StrongPass1!"))
            .await
            .unwrap();

        let cashier = create_user(
            &pool,
            &admin,
            CreateUserRequest {
                email: "cashier@dainty.test".to_string(),
                first_name: "Jane".to_string(),
                last_name: "Doe".to_string(),
                role: Role::Cashier,
                password: "CashierPass1!".to_string(),
            },
        )
        .await
        .unwrap();

        // Valid login
        let ok = login(
            &pool,
            LoginRequest {
                email: "cashier@dainty.test".to_string(),
                password: "CashierPass1!".to_string(),
            },
        )
        .await;
        assert!(ok.is_ok());

        // Wrong password
        let bad = login(
            &pool,
            LoginRequest {
                email: "cashier@dainty.test".to_string(),
                password: "WrongPassword!".to_string(),
            },
        )
        .await;
        assert!(matches!(bad, Err(AppError::Validation { .. })));

        // Deactivate and confirm login blocked while audit logs remain
        set_user_active(&pool, &admin, i64::from(cashier.id), false)
            .await
            .unwrap();
        let blocked = login(
            &pool,
            LoginRequest {
                email: "cashier@dainty.test".to_string(),
                password: "CashierPass1!".to_string(),
            },
        )
        .await;
        assert!(matches!(blocked, Err(AppError::Forbidden)));

        let audit_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM audit_logs")
            .fetch_one(&pool)
            .await
            .unwrap();
        assert!(audit_count >= 3);
    }

    #[tokio::test]
    async fn rbac_guards_reject_unauthenticated_and_cashier_for_admin() {
        let pool = setup_test_pool().await;
        let state = AppState::new(
            pool,
            AppConfig {
                db_path: PathBuf::from(":memory:"),
                app_version: "0.1.0-test".to_string(),
            },
        );

        assert!(matches!(
            require_session(&state).await,
            Err(AppError::Unauthorized)
        ));

        {
            let mut guard = state.session.write().await;
            *guard = Some(Session {
                user_id: 2,
                email: "cashier@dainty.test".to_string(),
                display_name: "Cashier".to_string(),
                role: Role::Cashier,
                issued_at: "2026-12-26T00:00:00.000Z".to_string(),
            });
        }

        assert!(matches!(
            require_role(&state, Role::Admin).await,
            Err(AppError::Forbidden)
        ));
        assert!(require_permission(&state, PermissionModule::Cashier)
            .await
            .is_ok());
        assert!(matches!(
            require_permission(&state, PermissionModule::Settings).await,
            Err(AppError::Forbidden)
        ));
    }

    #[tokio::test]
    async fn cannot_deactivate_self_or_last_active_admin() {
        let pool = setup_test_pool().await;
        let admin = setup_initial_admin(&pool, admin_setup_req("admin@dainty.test", "StrongPass1!"))
            .await
            .unwrap();

        let self_res = set_user_active(&pool, &admin, i64::from(admin.user_id), false).await;
        assert!(matches!(self_res, Err(AppError::Validation { .. })));

        // Simulated different actor trying to deactivate the only active admin
        let other_actor = Session {
            user_id: 999,
            email: "other@dainty.test".to_string(),
            display_name: "Other".to_string(),
            role: Role::Admin,
            issued_at: "2026-12-26T00:00:00.000Z".to_string(),
        };
        let last_admin_res =
            set_user_active(&pool, &other_actor, i64::from(admin.user_id), false).await;
        assert!(matches!(last_admin_res, Err(AppError::Conflict { .. })));
    }

    #[tokio::test]
    async fn validation_rejects_invalid_email_blank_name_and_short_password() {
        let pool = setup_test_pool().await;

        let bad_email = setup_initial_admin(&pool, admin_setup_req("not-an-email", "StrongPass1!"))
            .await;
        assert!(matches!(bad_email, Err(AppError::Validation { field, .. }) if field == "email"));

        let short_pw = setup_initial_admin(&pool, admin_setup_req("admin@dainty.test", "short"))
            .await;
        assert!(matches!(short_pw, Err(AppError::Validation { field, .. }) if field == "password"));

        let blank_name = setup_initial_admin(
            &pool,
            SetupAdminRequest {
                email: "admin@dainty.test".to_string(),
                first_name: "   ".to_string(),
                last_name: "User".to_string(),
                password: "StrongPass1!".to_string(),
            },
        )
        .await;
        assert!(matches!(blank_name, Err(AppError::Validation { field, .. }) if field == "first_name"));
    }
}
