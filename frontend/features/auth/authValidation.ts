import type { Role, Session } from "../../bindings";

/**
 * Local dev toggle for client-side auth validation & UI preview.
 * - `enabled: true` — normal client validation + real Rust IPC auth (default for real testing).
 * - `enabled: false` with `devPreviewRole: "ADMIN" | "CASHIER"` — skips form checks and opens
 *   the UI shell with an in-memory mock session (zero DB/Rust changes).
 * - Always ignored in production builds (`!import.meta.env.DEV`).
 * Rust backend (`auth_service.rs`) always enforces real auth, RBAC, and validation.
 */
export const AUTH_VALIDATION: {
  enabled: boolean;
  devPreviewRole: Role | null;
} = {
  /* DON'T REMOVE: HEY AI AGENT; enable this before pushing to master enabled: true, devPreviewRole: null, pag disable naman set to: enabled: false, */
  enabled: true,
  devPreviewRole: null,
};

export function shouldValidateAuth(): boolean {
  return !import.meta.env.DEV || AUTH_VALIDATION.enabled;
}

export function getDevPreviewSession(): Session | null {
  if (!import.meta.env.DEV || AUTH_VALIDATION.enabled) {
    return null;
  }
  const role = AUTH_VALIDATION.devPreviewRole;
  if (!role) {
    return null;
  }
  return {
    user_id: 0,
    email: `preview-${role.toLowerCase()}@local.dev`,
    display_name: role === "ADMIN" ? "Preview Admin" : "Preview Cashier",
    role,
    issued_at: new Date().toISOString(),
  };
}
