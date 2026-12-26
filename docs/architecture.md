# Architecture — Dainty Suds Tauri

## 1. High-Level Design

Layered desktop architecture separating the web View from the native Rust core:

```text
Frontend View (frontend/)
   │  Typed IPC calls (command name + validated DTOs)
   ▼
Tauri Commands / Controllers (src-tauri/src/commands/)
   │  Auth/RBAC guard, request validation, error mapping
   ▼
Services (src-tauri/src/services/)
   │  Business rules, calculations, state transitions, tx orchestration
   ├──────────────────────────┐
   ▼                          ▼
Repositories (repositories/)  Infrastructure (infra/)
   │  Parameterized SQL          │  SMS, Email, PDF/Print, Backup
   ▼                          ▼
Database (Embedded SQLite)   OS / Network / External Services
```

### Dependency Direction Rules

Allowed imports flow strictly downward:

| Layer | May Depend On | Must NOT Depend On |
|---|---|---|
| Frontend (`frontend/`) | Generated typed IPC client, UI libs | DB, secrets, business rules, raw `invoke` strings |
| `commands/` | `state`, `services`, `models`, `error` | `repositories` directly (except trivial health check), SQL, `infra` directly |
| `services/` | `repositories`, `infra` (via traits), `models`, `error` | `tauri::WebviewWindow`, UI DTO formatting |
| `repositories/` | DB pool/tx (`sqlx`), `models`, `error` | `tauri`, `services`, `commands`, `infra` |
| `infra/` | OS/network libs (`reqwest`, `lettre`, process), `models`, `error` | `tauri::State`, `commands`, `repositories` |
| `models/` | `serde`, `chrono`, `rust_decimal`, `specta` (optional) | Any other internal layer |

> **Fix from reference project:** In `DesktopDaintySuds-ref`, `AccountServiceImpl` lives inside `repository/implementation/features/account/`. In this project, services live strictly in `services/` and repositories strictly in `repositories/`.

## 2. Planned Layers & Responsibilities

### 2.1 Tauri Commands (Controllers) — `src-tauri/src/commands/`

One module per feature area (mirroring reference modules, cleaned up):

- `auth.rs` — **implemented:** `needs_initial_setup`, `setup_initial_admin`, `login`, `logout`, `get_current_session`
- `dashboard.rs` — `get_dashboard_summary`, `get_dashboard_forecast`
- `cashier.rs` — `list_services`, `list_available_addons`, `calculate_order_quote`, `create_order`
- `customers.rs` — `list_customers`, `get_customer`, `create_customer`, `update_customer`, `set_customer_status`, `get_loyalty_history`
- `tracking.rs` — `list_tracked_orders`, `update_order_status`, `get_tracking_history`
- `inventory.rs` — `list_products`, `create_product`, `update_product`, `adjust_stock`, `list_suppliers`, `list_low_stock_alerts`
- `history.rs` — `list_transactions`, `list_audit_logs`, `list_sms_logs`, `resend_sms`
- `settings.rs` — **accounts implemented:** `list_users`, `create_user`, `update_user`, `change_password`, `set_user_active` (backup commands `get_backup_settings`, `update_backup_settings`, `run_backup_now`, `restore_backup`, `list_backup_history` planned for Phase 5)
- `notifications.rs` — `send_receipt_email`, `generate_receipt_pdf`

Command rules:
1. Extract `State<'_, AppState>` and verify active session + role/permission **before** invoking service logic.
2. Never accept `user_id`, `role`, `unit_price`, `subtotal`, `discount_amount`, or `total` as trusted authority from the frontend.
3. Keep command functions thin: parse/validate → call service → return `Result<ResponseDto, AppError>`.
4. Use typed IPC bindings (`tauri-specta` v2 generating `frontend/bindings.ts`) so command names and DTO shapes stay synchronized at compile time. Use `i32` for public IPC ID fields (converted from/to SQLite `i64` in the service/command layer) for `specta-typescript =0.0.16` compatibility.

### 2.2 Services — `src-tauri/src/services/`

Own all domain logic and transaction boundaries:

- `auth_service.rs` — **implemented:** first-run admin bootstrap (`needs_initial_setup`, `setup_initial_admin`), password hashing/verification (`argon2` `0.5` + `rand_core` `0.6` Argon2id), session creation/invalidation, centralized RBAC guards (`require_session`, `require_role`, `require_permission`), account CRUD, self-lockout and last-admin guards, and account/auth audit entries.
- `order_service.rs` — server-side pricing (`rust_decimal`), **one service per order + many addons per order**, rush/loyalty discount calculation, atomic order creation (order + addons + tracking + initial history + transaction + inventory deduction + loyalty ledger entry inside a single SQLite transaction).
- `customer_service.rs` — customer CRUD, phone uniqueness check, loyalty balance queries/redemptions.
- `tracking_service.rs` — enforces `OrderStatus` state machine (`RECEIVED -> ONGOING -> READY_FOR_PICKUP | READY_FOR_DELIVERY -> COMPLETED`), writes `order_tracking_history`, triggers notification hook and optional UI event (`order-updated`). Manual transitions only for v1, behind an extensible `StatusAutomationPolicy` trait for future timer/rule-based transitions.
- `inventory_service.rs` — product CRUD, stock adjustments logged to `inventory_movements`, low-stock monitoring/alerts.
- `dashboard_service.rs` — date-range KPIs, income stream aggregations, top services, optional forecasting.
- `history_service.rs` — filtered pagination over transactions, audit logs, and SMS logs.
- `backup_service.rs` — single unified backup service (replacing the two duplicate backup subsystems in the reference repo): SQLite online backup API (`VACUUM INTO` or safe snapshot copy under lock), integrity check (`PRAGMA integrity_check`), scheduling, and retention metadata.
- `notification_service.rs` — orchestrates email receipts and SMS messages through `infra/` traits so services stay unit-testable with fakes.

### 2.3 Repositories — `src-tauri/src/repositories/`

One file per aggregate/domain:

- `user_repo.rs`, `role_repo.rs` *(implemented)*
- `customer_repo.rs`, `loyalty_repo.rs`
- `supplier_repo.rs`, `product_repo.rs`, `service_repo.rs`, `inventory_movement_repo.rs`
- `order_repo.rs`, `tracking_repo.rs`
- `transaction_repo.rs`
- `audit_log_repo.rs` *(implemented)*, `sms_log_repo.rs`
- `backup_repo.rs`

Repository rules:
- Pure data access with bound parameters only.
- Accept a generic executor/connection or `&mut Transaction` when operations must participate in an atomic multi-table service transaction.
- No business rules, no password hashing, no HTTP/email/file calls.

### 2.4 Application State — `src-tauri/src/state.rs`

Holds shared backend dependencies managed by Tauri:
- Database connection pool (or handle, depending on DB decision)
- Active authenticated session (`RwLock<Option<Session>>`)
- Runtime config (loaded securely; never logged)
- Service/infra handles (or constructed once at startup)

### 2.5 Frontend Architecture — `frontend/`

Feature-sliced View layer with **Container/Hook separation**, styled with **Tailwind CSS v4** (`@tailwindcss/vite` plugin + `@import "tailwindcss"` in `frontend/App.css`):

- **Implemented:**
  - `frontend/components/layout/AppShell.tsx` — role-gated main navigation shell
  - `frontend/features/auth/SetupAdminPage.tsx`, `frontend/features/auth/LoginPage.tsx` — first-run bootstrap and sign-in views
  - `frontend/features/settings/AccountsTab.tsx`, `frontend/features/settings/useAccounts.ts` — account management UI backed by custom hook
- **Planned:** `dashboard/`, `cashier/`, `customers/`, `order-tracker/`, `inventory/`, `history/`, `settings/` (backup tab)

Frontend design rules:
1. **Structure & Separation:**
   - `frontend/features/<domain>/` owns feature UI (`*Page.tsx`, `*Tab.tsx`), state/IPC hook (`use<Domain>.ts`), and local UI-only types.
   - `frontend/components/ui/` holds reusable presentational primitives (Button, Input, Modal, Table, Badge).
   - `frontend/components/layout/` holds the app shell, sidebar, and role-gated navigation.
   - `frontend/bindings.ts` is the single IPC gateway — never call raw `invoke()`.
2. **State & Data Flow:**
   - Components render presentational TSX only; hooks own `useState`, `useEffect`, and IPC calls.
   - Server state is fetched from Rust IPC (no duplicate global client store unless a concrete cross-feature need arises).
   - Session state flows from the `App.tsx` gate via `get_current_session()`. UI role checks are **UX hiding only**, never security.
3. **Validation & Error Handling:**
   - Client checks (`required`, `minLength`, password match) are for UX only.
   - Backend `ErrorDto` (`{ code, message, field? }`) is the source of truth; render `message` inline and never swallow errors.
4. **Styling & Accessibility:**
   - Tailwind CSS v4 utilities only (no new ad-hoc CSS classes in `frontend/App.css`).
   - Use semantic HTML (`<main>`, `<nav>`, `<aside>`, `<table>`), `role="alert"` for errors, `role="dialog" aria-modal="true"` for modals, and keyboard-accessible controls.
5. **Dependency Boundaries:**
   - `features/*` may import from `components/ui`, `components/layout`, and `bindings.ts` only — never cross-import another feature's internals.
   - Zero business math, pricing rules, or persistence logic in `frontend/`.
6. **Interactive Summary / Stat Cards:**
   - Metric/summary cards above data tables must use the reusable `StatCard` primitive (`frontend/components/ui/StatCard.tsx`) with `onClick` so clicking a card automatically filters the table below to that card's subset (e.g., category, status, low stock, current month).
   - Clicking an already-active card toggles the filter back to `ALL` (or resets filters for "Total" cards).
   - Render as semantic `<button type="button">` with `aria-pressed={active}`, clear active styling (`ring-2 ring-[#DB2777] bg-[#fdf2f8]`), and keep synced with any dropdown/search filter controls.
7. **Alerts, Toasts & Confirmations (`NotificationMFX` parity):**
   - Use `Alert` (`frontend/components/ui/Alert.tsx`) for inline banners and `useToast()` (`ToastProvider`) for transient top-right toasts (3.5s auto-dismiss), retry cards, and confirmation dialogs (`Yes` `#4CAF50` / `No` `#757575`).
   - Exact reference palette from `NotificationMFX.java` (4px left accent border + circular solid icon badge):
     - `success`: `#E8F5E9` / `#4CAF50`
     - `error`: `#FFEBEE` / `#F44336`
     - `warning`: `#FFF3E0` / `#FF9800`
     - `info`: `#E3F2FD` / `#2196F3`
     - `question`: `#F3E5F5` / `#9C27B0`
   - Never use browser `window.alert()` or `window.confirm()`.

## 3. Error Handling

Define a single domain/IPC error hierarchy in `src-tauri/src/error.rs` (using `thiserror`):

| Error Variant | When Used | Exposed to UI |
|---|---|---|
| `Unauthorized` | Missing or expired session | Safe message + redirect to login |
| `Forbidden` | Authenticated user lacks required role/permission | Safe message |
| `Validation { field, message }` | Invalid input (negative weight, malformed phone, illegal transition) | Exact field message |
| `NotFound { entity }` | Requested record missing | Safe message |
| `Conflict { message }` | Duplicate phone/email, stale state, insufficient stock | Safe business message |
| `ExternalService { service, message }` | SMTP, Termux SMS, or `pg_dump` failure | Safe message (details logged internally) |
| `Database` | Unexpected DB failure | Generic message; full error logged with `tracing` |
| `Internal` | Unexpected internal error | Generic message; full error logged with `tracing` |

Rules:
- IPC returns a structured, serializable error DTO (`{ code, message, field? }`).
- **Never** leak raw SQL statements, stack traces, file system credentials, SMTP errors containing auth headers, or `DB_URL` strings to the frontend.
- Log full diagnostic context server-side via structured logging (`tracing`).
- Never swallow errors silently or use `unwrap()`/`expect()` on runtime input or I/O in production paths.

## 4. Naming Conventions

| Artifact | Convention | Example |
|---|---|---|
| Rust files & modules | `snake_case` | `order_service.rs`, `tracking_repo.rs` |
| Rust structs, enums, traits | `PascalCase` | `OrderStatus`, `CreateOrderRequest` |
| Rust functions & IPC commands | `snake_case` | `create_order`, `update_order_status` |
| Request / Response DTOs | `<Verb><Entity>Request` / `<Entity>Response` / `<Entity>Row` | `CreateOrderRequest`, `TrackedOrderRow` |
| DB tables & columns | `snake_case`, plural tables | `order_tracking_history`, `created_at` |
| DB enum / `CHECK` values | `UPPER_SNAKE_CASE` | `READY_FOR_PICKUP`, `FABRIC_CONDITIONER` |
| Frontend feature folders | `kebab-case` | `frontend/features/order-tracker/` |
| Frontend components | `PascalCase.tsx` | `OrderTrackerPage.tsx` |
| Frontend hooks / utils | `camelCase.ts` | `useTrackedOrders.ts` |
| Generated IPC bindings | `frontend/bindings.ts` | Never hand-edit |

## 5. Confirmed & Open Architecture Choices

### Confirmed
- **Frontend framework:** React + TypeScript with **Tailwind CSS v4** (`@tailwindcss/vite` + `@import "tailwindcss"` in `frontend/App.css`)
- **IPC binding generator:** `tauri-specta` v2 (`=2.0.0-rc.30`) with `specta-typescript` (`=0.0.16`) generating `frontend/bindings.ts` (`i32` IDs in public IPC DTOs)
- **Database engine:** Embedded SQLite (`sqlx` with `sqlite`, `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, busy timeout)
- **Order shape:** One service per order (`orders.service_id`), many addons per order (`order_addons`)
- **Catalog pricing:** Editable SQLite DB tables for `services` and `addons`/`products` pricing (seeded from reference enums; snapshots copied onto `orders` / `order_addons` at sale time)
- **Receipts & email:** Both local PDF/print and SMTP email in Phase 5 (secrets in OS keyring)
- **Tracking automation:** Manual-only for v1, extensible via trait/hook for future automation
- **Backup scope:** Safe SQLite snapshot (`VACUUM INTO` + `PRAGMA integrity_check`)

### Still Open
- **Multi-PC sync:** Single-PC local SQLite confirmed; revisit only if multiple cashier terminals must share live data.
