# Architecture — Dainty Suds Tauri

## 1. High-Level Design

Layered desktop architecture separating the web View from the native Rust core:

```text
Frontend View (src/)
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
| Frontend (`src/`) | Generated typed IPC client, UI libs | DB, secrets, business rules, raw `invoke` strings |
| `commands/` | `state`, `services`, `models`, `error` | `repositories` directly (except trivial health check), SQL, `infra` directly |
| `services/` | `repositories`, `infra` (via traits), `models`, `error` | `tauri::WebviewWindow`, UI DTO formatting |
| `repositories/` | DB pool/tx (`sqlx`), `models`, `error` | `tauri`, `services`, `commands`, `infra` |
| `infra/` | OS/network libs (`reqwest`, `lettre`, process), `models`, `error` | `tauri::State`, `commands`, `repositories` |
| `models/` | `serde`, `chrono`, `rust_decimal`, `specta` (optional) | Any other internal layer |

> **Fix from reference project:** In `DesktopDaintySuds-ref`, `AccountServiceImpl` lives inside `repository/implementation/features/account/`. In this project, services live strictly in `services/` and repositories strictly in `repositories/`.

## 2. Planned Layers & Responsibilities

### 2.1 Tauri Commands (Controllers) — `src-tauri/src/commands/`

One module per feature area (mirroring reference modules, cleaned up):

- `auth.rs` — `login`, `logout`, `get_current_session`
- `dashboard.rs` — `get_dashboard_summary`, `get_dashboard_forecast`
- `cashier.rs` — `list_services`, `list_available_addons`, `calculate_order_quote`, `create_order`
- `customers.rs` — `list_customers`, `get_customer`, `create_customer`, `update_customer`, `set_customer_status`, `get_loyalty_history`
- `tracking.rs` — `list_tracked_orders`, `update_order_status`, `get_tracking_history`
- `inventory.rs` — `list_products`, `create_product`, `update_product`, `adjust_stock`, `list_suppliers`, `list_low_stock_alerts`
- `history.rs` — `list_transactions`, `list_audit_logs`, `list_sms_logs`, `resend_sms`
- `settings.rs` — `list_users`, `create_user`, `update_user`, `change_password`, `set_user_active`, `get_backup_settings`, `update_backup_settings`, `run_backup_now`, `restore_backup`, `list_backup_history`
- `notifications.rs` — `send_receipt_email`, `generate_receipt_pdf`

Command rules:
1. Extract `State<'_, AppState>` and verify active session + role/permission **before** invoking service logic.
2. Never accept `user_id`, `role`, `unit_price`, `subtotal`, `discount_amount`, or `total` as trusted authority from the frontend.
3. Keep command functions thin: parse/validate → call service → return `Result<ResponseDto, AppError>`.
4. Use typed IPC bindings (e.g., `tauri-specta` generating `src/bindings.ts`) so command names and DTO shapes stay synchronized at compile time.

### 2.2 Services — `src-tauri/src/services/`

Own all domain logic and transaction boundaries:

- `auth_service.rs` — password verification (Argon2id), session creation/invalidation, RBAC checks, account audit entries.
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

- `user_repo.rs`, `role_repo.rs`
- `customer_repo.rs`, `loyalty_repo.rs`
- `supplier_repo.rs`, `product_repo.rs`, `service_repo.rs`, `inventory_movement_repo.rs`
- `order_repo.rs`, `tracking_repo.rs`
- `transaction_repo.rs`
- `audit_log_repo.rs`, `sms_log_repo.rs`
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

### 2.5 Frontend View — `src/`

Organize by feature module matching backend domains:
- `auth/`, `dashboard/`, `cashier/`, `customers/`, `order-tracker/`, `inventory/`, `history/`, `settings/`
- Shared UI primitives and layout shell only
- Zero business math or persistence logic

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
| Frontend feature folders | `kebab-case` | `src/features/order-tracker/` |
| Frontend components | `PascalCase.tsx` | `OrderTrackerPage.tsx` |
| Frontend hooks / utils | `camelCase.ts` | `useTrackedOrders.ts` |
| Generated IPC bindings | `src/bindings.ts` | Never hand-edit |

## 5. Confirmed & Open Architecture Choices

### Confirmed
- **Frontend framework:** React + TypeScript
- **Database engine:** Embedded SQLite (`sqlx` with `sqlite`, `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, busy timeout)
- **Order shape:** One service per order (`orders.service_id`), many addons per order (`order_addons`)
- **Catalog pricing:** Editable SQLite DB tables for `services` and `addons`/`products` pricing (seeded from reference enums; snapshots copied onto `orders` / `order_addons` at sale time)
- **Receipts & email:** Both local PDF/print and SMTP email in Phase 5 (secrets in OS keyring)
- **Tracking automation:** Manual-only for v1, extensible via trait/hook for future automation
- **Backup scope:** Safe SQLite snapshot (`VACUUM INTO` + `PRAGMA integrity_check`)

### Still Open
- **IPC binding generator:** Confirm `tauri-specta` v2 vs manual typed wrappers.
- **Multi-PC sync:** Single-PC local SQLite confirmed; revisit only if multiple cashier terminals must share live data.
