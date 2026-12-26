# Security Guidelines — Dainty Suds Tauri

## 1. Security Findings in Reference Project (Do Not Carry Over)

Issues identified during read-only inspection of `DesktopDaintySuds-ref`:

1. **Committed `.env` in public repository** — `.env` is tracked at repo root of a public GitHub repository. All secrets inside it must be treated as exposed and rotated.
2. **Hardcoded SMTP credentials in source** — `EmailSender.java` embeds a Gmail address and app password directly in code. Must be revoked/rotated and replaced with runtime secret storage.
3. **Environment variable dump on startup** — `DaintySudsMain.java` prints all environment variables when `APP_ENV=development`. Never dump env vars or config maps to stdout/logs.
4. **Weak password hashing** — `PasswordEncoder.java` uses unsalted-strength single-pass SHA-256 (`{salt}:{hash}`) with non-constant-time `String.equals()`. Replace with **Argon2id**.
5. **Unauthenticated LAN SMS server** — `.docs/TermuxIntegrationApi.md` documents a Flask HTTP server listening on `0.0.0.0:5000` over plain HTTP with no authentication token or rate limit.
6. **Financial & audit history cascade deletes** — Reference SQL applies `ON DELETE CASCADE` to `orders`, `transactions`, `loyalty_points`, and all 3 audit tables, risking silent history loss.
7. **Missing FKs & inconsistent authorization** — Missing FK constraints on `order_notifications.order_id`, `transactions.staff_id`, and `order_tracking_history.changed_by`; no centralized server-side RBAC guard per action.
8. **Shell/backup argument safety** — `BackupService.java` invokes `pg_dump` passing `PGPASSWORD` in process env and accepts DB name parsed from JDBC URL. Validate DB config and backup paths strictly.

> Note: No credential values from the reference repository are reproduced in this repo.

## 2. Least-Privilege Tauri v2 Capabilities

Default posture: **deny everything** in `src-tauri/capabilities/` and grant only what each window explicitly needs.

- **Main WebView window** (`core:default` minimal set only):
  - **Do NOT** grant `shell:allow-execute`, `shell:allow-spawn`, or unrestricted `shell`.
  - **Do NOT** grant `fs:allow-read` / `fs:allow-write` across `$HOME`, `$DOCUMENT`, or wildcard paths from the frontend. All file I/O (backups, PDF receipts) runs inside Rust after strict path validation.
  - **Do NOT** grant `http:allow-fetch` directly from the WebView for SMS/email APIs. External HTTP calls execute inside Rust `infra/`.
  - If a native folder/file picker is needed (e.g., choosing backup directory), allow **only** `dialog:allow-open` / `dialog:allow-save` with explicit extensions, and validate the returned path inside Rust (reject path traversal / system dirs).
- **Content Security Policy (CSP):**
  - Configure strict CSP in `tauri.conf.json` (no `unsafe-eval`, restrict `connect-src` to `ipc:` / `http://ipc.localhost` and local asset protocols only).
  - Never inject untrusted user input (customer names, remarks, SMS bodies) with `dangerouslySetInnerHTML` or unescaped HTML templates (especially in receipt HTML rendering).
- **Asset isolation:**
  - Keep images and icons bundled; avoid loading arbitrary remote URLs or local `file://` paths directly from user data.

## 3. Authentication, Sessions & RBAC

- **Password hashing:** `argon2` (**Argon2id**, unique random salt per user, default OWASP-safe params).
  - Verify using constant-time comparison built into `argon2`.
  - For legacy SHA-256 user rows imported from PostgreSQL, verify the legacy `{salt}:{hash}` value once on login using constant-time comparison (`subtle`) and immediately re-hash to Argon2id in SQLite. Remove the legacy verification path once all accounts migrate.
- **Session management:**
  - Store authenticated `Session` (`user_id`, `role`, `permissions`, `issued_at`) strictly in Rust `AppState`.
  - Clear session on logout and window shutdown.
  - Never store raw passwords or authoritative role claims in `localStorage` or frontend state.
- **Authorization:**
  - Every protected IPC command validates an active session (`ping_db`, `get_current_session`, `logout`, `login`, `needs_initial_setup`, and empty-DB-only `setup_initial_admin` are the only exceptions).
  - Enforce RBAC server-side (`ADMIN` vs `CASHIER` + `role_permissions`) inside Rust before calling any write or admin service.
  - Account deactivation uses soft-delete (`is_active = false`), never hard-delete, so audit logs remain intact.
- **Audit logging:**
  - Log logins, failed logins, account/password changes, stock adjustments, order cancellations/edits, and backup/restore events.
  - Never log plaintext passwords, password hashes, tokens, or SMTP/DB credentials in `audit_logs.details`.

## 4. Input Validation

Validate **in Rust** at the command/service boundary (frontend validation via Zod/forms is UX only, never a security boundary):

- **Numeric bounds:** `weight_kg > 0`, `quantity >= 0` (stock) / `> 0` (order addons), `cost >= 0`, `unit_price >= 0`, `reorder_threshold >= 0`, max sane upper bounds to prevent overflow.
- **Money arithmetic:** use `rust_decimal::Decimal` (never `f32`/`f64`). Recompute `subtotal`, `discount_amount`, and `total` strictly on the backend from DB catalog prices and validated loyalty rules.
- **State machine validation:** enforce allowed `OrderStatus` transitions strictly in Rust (`RECEIVED -> ONGOING -> READY_FOR_PICKUP | READY_FOR_DELIVERY -> COMPLETED`).
- **String validation:** trim and bound lengths matching DB column limits (`first_name`, `last_name`, `phone_number`, `email`, `remarks`, `message`). Validate phone format (e.g., PH mobile normalization) and email syntax.
- **Backup/Restore paths:** canonicalize paths, enforce target stays within allowed backup directory, validate file extension and non-empty size, prevent symlink/traversal escapes (`..`).
- **HTML escaping:** escape all dynamic fields in `receipt-template.html` (Askama/Tera auto-escaping) before rendering/emailing/printing.
- **External subprocesses (if `pg_dump` / `pg_restore` is used):** invoke executable directly with argument array (never via `cmd /C` or shell string interpolation), validate executable path, pass DB password via child env (never CLI args), and capture stderr without echoing secrets.

## 5. Secret Handling

- **No secrets in git:** maintain `.env.example` with empty/placeholder keys only; gitignore `.env`, `*.db`, backup archives, certificates, and local logs.
- **Runtime secret storage:**
  - Prefer OS credential storage (Windows Credential Manager via `keyring` crate) for SMTP app passwords, DB passwords, and Termux API tokens in distributed builds.
  - For local dev only, load `.env` via `dotenvy` without ever printing loaded values.
- **Error & log redaction:** scrub `DATABASE_URL`, `PGPASSWORD`, SMTP passwords, and API tokens from `tracing` logs and IPC errors.
- **Termux SMS hardening (if kept):** require a shared bearer token header (`X-API-Token`) and restrict to known LAN subnet/host; keep timeouts short so UI never hangs; validate phone/message before sending.

## 6. SQL Parameterization & Database Integrity

- **Parameterized queries only:** every query must use bound parameters (`sqlx::query!` / `sqlx::query_as!` or `.bind(...)`). **Zero** string formatting (`format!`) for SQL values.
- **Dynamic filters/sorting:** if supporting user-selected sort columns or directions, map input through an explicit `match` allowlist of static column names.
- **Transactions & concurrency:** wrap multi-step writes (order creation, stock deduction, loyalty redemption/earn, transaction insert) in a single DB transaction (`sqlx::Transaction`). Lock or conditionally update stock (`UPDATE products SET quantity = quantity - $1 WHERE id = $2 AND quantity >= $1`) to prevent negative stock races.
- **SQLite integrity & safety:** enable `PRAGMA foreign_keys = ON;` on **every** connection (SQLite defaults to OFF!), `PRAGMA journal_mode = WAL;`, and a reasonable `busy_timeout`.
- **Foreign keys & retention:** enforce `ON DELETE RESTRICT` on `customers` / `orders` / `products` referenced by financial records, and `ON DELETE SET NULL` on `users` referenced by audit/tracking/SMS logs.
- **Backup file safety:** never copy a live WAL-mode SQLite file blindly; use `VACUUM INTO ?` (bound path validated in Rust) and verify with `PRAGMA integrity_check;`.
- **Decimal precision in SQLite:** store money as **integer minor units (centavos)** or normalized `TEXT` parsed via `rust_decimal` — never SQLite `REAL` (`f64`).
