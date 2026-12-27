use std::collections::HashMap;

use sqlx::{Executor, Row, Sqlite, SqlitePool};

use crate::error::AppError;
use crate::models::auth::{Role, RolePermissionRow, RoleRow};
use crate::repositories::checked_i32;

pub async fn list_roles(pool: &SqlitePool) -> Result<Vec<RoleRow>, AppError> {
    let rows = sqlx::query("SELECT id, name, description FROM roles ORDER BY id ASC")
        .fetch_all(pool)
        .await?;

    rows.into_iter()
        .map(|r| {
            let name_str: String = r.get("name");
            let name = Role::from_db_str(&name_str).ok_or_else(|| {
                AppError::Internal(format!("Unknown role in database: {name_str}"))
            })?;
            Ok(RoleRow {
                id: checked_i32(r.get("id"), "role_id")?,
                name,
                description: r.get("description"),
            })
        })
        .collect()
}

pub async fn get_role_id_by_name<'e, E>(executor: E, role: Role) -> Result<i64, AppError>
where
    E: Executor<'e, Database = Sqlite>,
{
    let id: Option<i64> = sqlx::query_scalar("SELECT id FROM roles WHERE name = ?1")
        .bind(role.as_str())
        .fetch_optional(executor)
        .await?;

    id.ok_or_else(|| AppError::NotFound {
        entity: format!("Role {}", role.as_str()),
    })
}

pub async fn list_role_permissions(
    pool: &SqlitePool,
    role: Role,
) -> Result<Vec<RolePermissionRow>, AppError> {
    let rows = sqlx::query(
        "SELECT p.module_name, rp.can_view, rp.can_edit, rp.can_delete \
         FROM role_permissions rp \
         INNER JOIN roles r ON r.id = rp.role_id \
         INNER JOIN permissions p ON p.id = rp.permission_id \
         WHERE r.name = ?1",
    )
    .bind(role.as_str())
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| RolePermissionRow {
            module_name: r.get("module_name"),
            can_view: r.get::<i64, _>("can_view") == 1,
            can_edit: r.get::<i64, _>("can_edit") == 1,
            can_delete: r.get::<i64, _>("can_delete") == 1,
        })
        .collect())
}

pub async fn list_all_role_permissions(
    pool: &SqlitePool,
) -> Result<HashMap<Role, Vec<RolePermissionRow>>, AppError> {
    let rows = sqlx::query(
        "SELECT r.name AS role_name, p.module_name, rp.can_view, rp.can_edit, rp.can_delete \
         FROM role_permissions rp \
         INNER JOIN roles r ON r.id = rp.role_id \
         INNER JOIN permissions p ON p.id = rp.permission_id",
    )
    .fetch_all(pool)
    .await?;

    let mut map: HashMap<Role, Vec<RolePermissionRow>> = HashMap::new();
    for r in rows {
        let role_name: String = r.get("role_name");
        let role = Role::from_db_str(&role_name)
            .ok_or_else(|| AppError::Internal(format!("Unknown role in database: {role_name}")))?;
        map.entry(role).or_default().push(RolePermissionRow {
            module_name: r.get("module_name"),
            can_view: r.get::<i64, _>("can_view") == 1,
            can_edit: r.get::<i64, _>("can_edit") == 1,
            can_delete: r.get::<i64, _>("can_delete") == 1,
        });
    }
    Ok(map)
}
