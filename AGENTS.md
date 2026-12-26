# Agent Rules — Dainty Suds Tauri

These rules apply to **every** AI agent and contributor session working in `path/to/your/project`.

## 1. Read-Only Reference Rule (Absolute)

Clone the original upstream repository (`https://github.com/primooo05/DesktopDaintySuds`) shallowly (`--depth=1`) into a separate read-only directory outside this workspace (e.g., `DesktopDaintySuds-ref`). That reference clone is **READ-ONLY** in every session.

- **NEVER** create, edit, move, delete, format, build, compile, install dependencies into, or execute anything inside the reference clone.
- **NEVER** read, copy, print, log, or commit secrets from its `.env` or hardcoded credentials inside reference source files (e.g., `EmailSender.java`).
- Use the reference clone **only** to inspect behavior, domain rules, enums, UI flows, and SQL history being migrated.

## 2. Scope & Clarification

- Stay strictly within the current task requested by the user.
- Do **not** scaffold, install packages, add external dependencies, or migrate code unless explicitly instructed.
- When requirements or business rules are ambiguous (DB engine, frontend framework, pricing overrides, permission matrix, legacy data migration), **stop and ask** instead of assuming.
- Verify gaps before acting; do not install missing system tools automatically. See [docs/setup.md](docs/setup.md) for prerequisites and commands.

## 3. Architecture Boundaries

Follow [docs/architecture.md](docs/architecture.md) strictly:

- **Frontend (`frontend/`)** is **View only**: no business logic, no pricing/discount calculations, no SQL, no direct filesystem/network secrets, no hardcoded role bypasses.
- **Commands (`src-tauri/src/commands/`)** are thin controllers: session/RBAC check, input validation, call service, map error. **No SQL in commands.**
- **Services (`src-tauri/src/services/`)** hold domain logic, state machine rules (e.g., `OrderStatus` transitions), and DB transaction orchestration.
- **Repositories (`src-tauri/src/repositories/`)** hold parameterized SQL only. No UI or Tauri window dependencies.
- **Infra (`src-tauri/src/infra/`)** isolates side effects (SMTP email, Termux SMS HTTP client, PDF receipts, backup process/scheduler).
- Dependency direction is strictly inward/downward: `UI -> IPC -> commands -> services -> repositories / infra -> DB / OS`.

## 4. Security Rules

Follow [docs/security.md](docs/security.md) strictly:

- Least-privilege Tauri v2 capabilities; never grant broad `shell`, `fs`, or `http` permissions to the WebView.
- Never trust client-supplied `user_id`, `role`, prices, totals, or discounts.
- Never concatenate strings into SQL; always use bound parameters.
- Never commit `.env` files, API keys, SMTP passwords, or DB passwords. Never print environment dumps in any mode.
- Hash passwords with **Argon2id** (do **not** carry over reference SHA-256 hashing).
- Never use `ON DELETE CASCADE` on financial or audit records.

## 5. Testing & Quality

- Match established naming conventions and error types.
- Cover critical business rules with automated tests (unlike the reference project, which has `0` files in `src/test`):
  - Order state machine transitions (`OrderStatus`)
  - Atomic order creation & rollback on insufficient stock
  - Loyalty balance updates and redemption limits
  - RBAC denial for unauthorized commands
  - Input validation boundaries (negative weights/prices/quantities, invalid phone/email)
- Keep test helpers, seeders, and simulators **out** of production runtime code (fix the reference anti-pattern where `utils/testdata/` and `utils/simulator/` lived in `src/main/java`).
- Report verification commands and exact results honestly; never claim checks passed if they were not run.
