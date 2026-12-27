# Migration Inventory & Order — Dainty Suds Tauri

Source inspected (read-only): separate shallow clone (`--depth=1`) of `https://github.com/primooo05/DesktopDaintySuds` (e.g., `../DesktopDaintySuds-ref`)
Metrics observed on `2026-12-26`: **153 Java files**, **0 automated tests in `src/test`**, **15 FXML views**, **10 CSS files**, **3 SQL files**, **11 image assets**.

---

## 1. Reference Project Stack Inventory

| Category | Reference Technology | Notes / Issues |
|---|---|---|
| Language / Build | Java 17 (source target) + Maven (`mvnw`) | Duplicate `<junit.version>` property in `pom.xml` |
| Desktop UI | JavaFX 23 (`controls`, `fxml`, `web`, `swing`) | 15 FXML views, 10 CSS stylesheets |
| UI Libraries | MaterialFX `11.17.0`, ControlsFX `11.2.1`, FormsFX `11.6.0`, ValidatorFX `0.5.0`, TilesFX `21.0.3`, Ikonli `12.4.0` (`materialdesign2`) | All replaced by chosen web UI toolkit |
| Database | PostgreSQL (`42.7.3`) + HikariCP (`5.1.0`) | `V1__initial_schema.sql` contains scratch DDL/DML; `V2` view conflicts with dropped columns in `V1`; `v3` trigger denormalizes customer fields |
| Migrations (test scope) | Flyway `11.16.0` | Scoped to `test` in `pom.xml` |
| Config | `dotenv-java 3.0.0` **and** `java-dotenv 5.2.2` | Duplicate dotenv libraries; `.env` committed to public repo |
| JSON | Gson `2.10.1` | Replaced by `serde` / `serde_json` |
| PDF Receipts | `itextpdf 5.5.13.3` + `templates/receipt-template.html` | Replace with safe templated HTML → PDF/print |
| Email | `javax.mail 1.6.2` (Gmail SMTP port 587 STARTTLS) | Hardcoded credentials in `EmailSender.java` — must rotate |
| SMS | Termux Flask HTTP server (`POST /send-sms`, `GET /status`, port `5000`) | Unauthenticated HTTP on LAN; see `security.md` |
| Password Hashing | Custom salted SHA-256 (`PasswordEncoder.java`) | Upgrade to Argon2id |
| Backups | Two overlapping implementations: `service/features/backup/` (DB metadata) and `service/security/` (`pg_dump` + `BackupScheduler` + `FileBackupRepositoryImpl`) | Unify into one service |
| Test Libs | JUnit 5 `5.10.2`, Testcontainers `1.19.8`, AssertJ `3.27.6` | `src/test` is empty; ad-hoc testers live in `src/main/java/.../utils/testdata/` and `utils/simulator/` |

---

## 2. Reference Feature & Module Inventory

### Views (`src/main/resources/.../view/`)
| FXML View | Controller(s) | Purpose | Migration Action |
|---|---|---|---|
| `login.fxml` | `LoginController` | Staff sign-in (`ADMIN` / `CASHIER`) | Migrate |
| `LoadingView.fxml` | `GlobalLoader` | Splash / loading indicator | Replace with app-shell loading state |
| `AdminDashboard.fxml` | `DashboardController` | KPI cards, sales/customer/inventory metrics, top services, forecasting | Migrate |
| `cashier.fxml` | `CashierController`, `AddonGridBuilder` | POS order entry, machine picker, addons, rush, delivery/pickup, loyalty redemption, payment/GCash proof | Migrate |
| `Customer.fxml` | `CustomerRelationshipController` | CRM customer CRUD, search, loyalty points | Migrate |
| `OrderTracker.fxml` | `OrderTrackerController`, `OrderListCell` | Active order status board, transitions, remarks, notifications | Migrate |
| `inventory.fxml` | `InventoryController` | Product CRUD, stock levels, reorder alerts, supplier info | Migrate |
| `history_page.fxml` | `HistoryPageController` | Shell hosting 3 tabs below | Migrate |
| `history_content/transaction.fxml` | `TransactionController` | Transaction records & stats | Migrate |
| `history_content/activity.fxml` | `activityController` | System/account/inventory audit log viewer | Migrate |
| `history_content/sms.fxml` | `smsController` | SMS delivery log viewer & stats | Migrate |
| `settings.fxml` | `SettingsController` | Shell hosting 2 tabs below | Migrate |
| `settings_content/account.fxml` | `AccountController` | User account management & password changes | Migrate |
| `settings_content/backup.fxml` | `BackupController` | Backup config, manual run, restore, history | Migrate |
| `test.fxml` | `testController` | Dev scratch view | **Skip** |

### Backend Services (`src/main/java/.../service/`)
- **Auth / Accounts:** `LoginService`, `AccountService` (impl misplaced in `repository/implementation/features/account/AccountServiceImpl.java`)
- **Customers / Loyalty:** `CustomerService`, `LoyaltyPointsService`, `CustomerDetailsRow`
- **Orders / Cashier:** `OrderService`, `ProductRow`
- **Order Tracking:** `OrderTrackingService`, `OrderStatusAutomationService`, `OrderTrackingNotifier`
- **Inventory:** `InventoryService`, `InventoryMonitoringService`, `InventoryProductRow`
- **Dashboard:** `DashboardService`, `DashboardForecasting`
- **History / Audit:** `TransactionService`, `AuditService`
- **SMS / Notifications:** `SmsService`, `SmsNotificationService`, `SmsDemoService` (skip demo service in prod), `EmailSender`, `InvoiceGenerator`
- **Backups:** `features/backup/BackupService` (+ `Impl`) and duplicate `security/BackupService` + `BackupScheduler`

### Domain Enums (`src/main/java/.../model/enums/`)
Verified exact values from reference source:
- `Role`: `ADMIN`, `CASHIER`
- `CustomerStatus`: `ACTIVE`, `INACTIVE`
- `OrderStatus`: `RECEIVED` → `ONGOING` → `READY_FOR_PICKUP` | `READY_FOR_DELIVERY` → `COMPLETED`
- `DeliveryType`: `DELIVERY`, `PICKUP`
- `PaymentType`: `CASH`, `GCASH`
- `Discounts`: `NONE`, `LOYALTY_POINTS`
- `GarmentType`: `HEAVY`, `LIGHT`, `MIXED`
- `Services`: `WASH_ONLY` (70.00), `DRY_ONLY` (70.00), `FOLD_ONLY` (35.00), `FULL_SERVICE` (175.00)
- `Addons`: `LIQUID_DETERGENT` (15.00), `FABRIC_CONDITIONER` (15.00), `ZONROX_COLOR_SAFE` (10.00), `FUR_REMOVAL` (30.00), `EXTRA_WASH_DRY` (20.00), `BLEACH` (10.00)
- `WashingMachines`: `WM_1`, `WM_2`, `WM_3`
- `ProductCategory`: `DETERGENT`, `FABRIC_CONDITIONER`, `BLEACH`, `FUR_REMOVAL`
- `BackupFrequency`: `DAILY`, `WEEKLY`, `MONTHLY`, `HOURLY`, `NEVER`
- `BackupStatus`: `SUCCESS`, `FAILURE`, `PARTIAL`, `IN_PROGRESS`
- `BackupType`: `MANUAL`, `AUTOMATIC`

### Assets (`src/main/resources/.../`)
- 11 images (`LogoClient.png`, `DaintySudsLaundry.png` QR, sidebar/product icons) — reusable
- `templates/receipt-template.html` — reference layout for receipt generation (must auto-escape dynamic values)

### Explicitly Skip Migrating
- `test.fxml` / `testController.java`
- `utils/testdata/*` and `utils/simulator/*` (replace with proper test fixtures and integration tests)
- `SmsDemoService` (keep mock/fake behind trait inside tests only)
- `NotificationMFX` / `ToolTip` / `ClickCooldown` / `SceneLoader` / `GlobalLoader` (UI framework concerns)
- Duplicate `security/BackupService` + `FileBackupRepositoryImpl` (consolidate into single backup service)
- `v3__trigger_schema.sql` sync trigger (replace with SQL view join)

---

## 3. Proposed Migration Order

Order prioritizes vertical slices from foundational security/data up to optional integrations:

1. **Phase 0 — Environment & Foundation *(Complete)***
   - Scaffolded Tauri v2 + React/TypeScript + embedded SQLite (`sqlx` with `WAL` mode, `PRAGMA foreign_keys = ON`), `AppState`, `AppError`, `tracing`, Biome, `tauri-specta` v2 (`frontend/bindings.ts`), and clean SQLite migrations (`0001_schema.sql`, `0002_views.sql`, `0003_seed.sql`).
   - **Gate:** app boots cleanly, runs migrations, passes `ping_db` health-check IPC command and `db.rs` tests.

2. **Phase 1 — Auth, RBAC & Account Settings *(Complete)***
   - Backend: `argon2` (`0.5`) + `rand_core` (`0.6`), `user_repo.rs`, `role_repo.rs`, `audit_log_repo.rs`, `auth_service.rs` (Argon2id login/logout, RBAC guards `require_session`/`require_role`/`require_permission`, account CRUD, self-lockout & last-admin guards, audit logging), thin IPC commands (`commands/auth.rs`, `commands/settings.rs`), auto-generated `frontend/bindings.ts` (`i32` IDs in public IPC DTOs for `specta-typescript =0.0.16`).
   - Frontend: Tailwind CSS v4 (`@tailwindcss/vite` + `@import "tailwindcss"` in `frontend/App.css`), `LoginPage.tsx`, role-gated `AppShell.tsx`, `AccountsTab.tsx` backed by `frontend/features/settings/useAccounts.ts`. (Initial `SetupAdminPage.tsx` first-run setup flow was later removed.)
   - **Gate passed:** `cargo test` (`11 passed; 0 failed`), `cargo check --bins` (0 errors/warnings), `pnpm run check` (Biome, 0 errors/warnings), `pnpm run build` (0 errors).

3. **Phase 2 — Master Data (Inventory + CRM) *(Complete)***
   - Backend: `models/master_data.rs`, `migrations/0004_product_categories.sql`, `category_repo.rs`, `supplier_repo.rs`, `product_repo.rs`, `service_repo.rs`, `customer_repo.rs`, `category_service.rs`, `supplier_service.rs`, `inventory_service.rs` (including low-stock monitoring and movement audit), `service_catalog_service.rs`, `customer_service.rs`, thin IPC commands (`commands/inventory.rs`, `commands/customers.rs`).
   - Views: `frontend/features/inventory/` (products, services, categories, suppliers, stock adjustment, movements modal), `frontend/features/customers/` (CRM table, form modal, loyalty ledger modal).
   - **Gate:** CRUD + stock adjustment audit/movement tests pass; zero negative stock races.

4. **Phase 3 — Core POS (Cashier + Order Tracking) *(Complete)***
   - Backend: `models/orders.rs`, `repositories/order_repo.rs`, `repositories/tracking_repo.rs`, `migrations/0005_order_tracking_view_total.sql`, `services/order_service.rs` (integer centavo server-side quote, flat service pricing, ₱50 rush fee, 1 pt = ₱1 loyalty redemption, +1 pt once-per-service-per-day earn rule, 13-digit GCash ref validation, machine occupancy guard, bulk addon fetch, `BEGIN IMMEDIATE` atomic checkout), `services/tracking_service.rs` (strict `OrderStatus` state machine + `BEGIN IMMEDIATE` CAS update), thin IPC commands (`commands/cashier.rs`, `commands/tracking.rs`), regenerated `frontend/bindings.ts`.
   - Frontend: `frontend/features/cashier/` (split into `CashierPage.tsx`, `useCashier.ts` reducer, `CustomerLookupCard`, `ServiceMachineCard`, `AddonGridCard`, `PaymentCard`, `OrderQuoteSummary`, `QuoteBreakdown`, `SegmentedToggle`, `OrderSuccessModal`) and `frontend/features/order-tracker/` (`OrderTrackerPage.tsx`, `useTrackedOrders.ts`, `OrderDetailModal.tsx`, `orderStatus.ts`), wired into `AppShell.tsx` via module-level `MODULE_VIEWS`. GCash proof-of-payment image upload remains deferred to Phase 5.
   - **Gate passed:** `cargo test` (`38 passed; 0 failed`), `cargo check --bins` (0 errors/warnings), scoped `biome check` on touched files (0 errors/warnings), `pnpm run build` (`tsc --noEmit && vite build`, 0 errors). (Pre-existing format diff in untouched `frontend/features/auth/authValidation.ts` left unchanged.)

5. **Phase 4 — Dashboard & History *(Complete)***
   - Backend: `models/analytics.rs`, `dashboard_repo.rs`, `transaction_repo.rs`, `sms_log_repo.rs`, `dashboard_service.rs` (date-range KPIs, top services, income streams, forecasting), `history_service.rs` (paginated transactions, audit logs, SMS logs), thin IPC commands (`commands/dashboard.rs`, `commands/history.rs`).
   - Views: `frontend/features/dashboard/` (KPIs, charts, side panels, `DashboardForecastView.tsx`), `frontend/features/history/` (landing view, Transactions / Activity / SMS views).
   - **Gate:** dashboard queries match seeded ledger data across ranges.

6. **Phase 5 — External Integrations & Packaging**
   - `infra/sms.rs` (Termux API behind trait with auth token + timeout + failure logging).
   - `infra/email.rs` (SMTP via OS keyring/env secrets, zero hardcoded credentials).
   - `infra/receipt.rs` (HTML template with strict escaping → PDF/print).
   - `infra/backup.rs` (unified backup/restore + scheduler + safe path validation).
   - Windows installer build (`tauri build`) and clean-machine smoke test.
   - **Gate:** full end-to-end POS flow + installer smoke test pass.

---

## 4. Confirmed Decisions & Remaining Questions

### Confirmed
1. **DB target:** Embedded **SQLite** (single local file, offline-first, WAL mode, `PRAGMA foreign_keys = ON`).
2. **Frontend framework:** **React + TypeScript**.
3. **Order shape:** **One service per order** (`orders.service_id`), **many addons per order/service** (`order_addons`).
4. **Legacy data:** **None** — starting from scratch with a clean embedded SQLite database (no legacy data import or dump file).
5. **SMS gateway:** Keep free **Termux API** smartphone gateway for ready-for-pickup/delivery notifications (hardened with shared token header in OS keyring / Windows Credential Manager).
6. **Tracking automation:** **Manual-only** for v1, designed behind a trait/hook for future timer/rule-based automation.
7. **Receipts & email:** **Both** local PDF/print and SMTP email (credentials stored in OS keyring / Windows Credential Manager) scheduled for **Phase 5**.
8. **Catalog pricing:** **Editable DB tables** for `services` and `addons`/`products` pricing, seeded with defaults from reference enums.
