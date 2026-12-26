import type { Role } from "../../bindings";

/** Mirrors `PermissionModule` in `src-tauri/src/models/auth.rs` and `0003_seed.sql`. */
export type ModuleKey =
  | "DASHBOARD"
  | "CASHIER"
  | "CUSTOMERS"
  | "TRACKING"
  | "INVENTORY"
  | "HISTORY"
  | "SETTINGS";

export interface ModulePermission {
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

const DENY_ALL: ModulePermission = {
  canView: false,
  canEdit: false,
  canDelete: false,
};

/**
 * View-only RBAC matrix mirroring `0003_seed.sql` (`role_permissions`).
 * IMPORTANT: UI gating only for navigation and mockup preparation.
 * Authoritative authorization is always enforced in Rust (`auth_service.rs`).
 */
const ROLE_PERMISSIONS: Record<
  Role,
  Partial<Record<ModuleKey, ModulePermission>>
> = {
  ADMIN: {
    DASHBOARD: { canView: true, canEdit: true, canDelete: true },
    CASHIER: { canView: true, canEdit: true, canDelete: true },
    CUSTOMERS: { canView: true, canEdit: true, canDelete: true },
    TRACKING: { canView: true, canEdit: true, canDelete: true },
    INVENTORY: { canView: true, canEdit: true, canDelete: true },
    HISTORY: { canView: true, canEdit: true, canDelete: true },
    SETTINGS: { canView: true, canEdit: true, canDelete: true },
  },
  CASHIER: {
    CASHIER: { canView: true, canEdit: true, canDelete: false },
    CUSTOMERS: { canView: true, canEdit: true, canDelete: false },
    TRACKING: { canView: true, canEdit: true, canDelete: false },
  },
};

export function getModulePermission(
  role: Role,
  module: ModuleKey,
): ModulePermission {
  return ROLE_PERMISSIONS[role][module] ?? DENY_ALL;
}

export function canViewModule(role: Role, module: ModuleKey): boolean {
  return getModulePermission(role, module).canView;
}

export function getDefaultModule(role: Role): ModuleKey {
  return role === "ADMIN" ? "DASHBOARD" : "CASHIER";
}
