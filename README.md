# Dainty Suds Tauri

Desktop laundry shop POS and management application migrating **DesktopDaintySuds** (created 2025, Java 17 + JavaFX 23) to **Tauri v2 + Rust** with a web UI View layer.

> **Status:** Phases 0–4 complete (foundation, Auth/RBAC & Settings, Master Data/Inventory/CRM, Core POS/Cashier/Order Tracking, Dashboard/Forecasting & History) — Tauri v2 + React/TypeScript + Tailwind CSS v4 + embedded SQLite + Argon2id auth + Biome. **Phase 5** (external integrations: Termux SMS, SMTP email, PDF receipts, SQLite backup, GCash proof upload, and installer packaging) remains. Starting from a fresh database (no legacy data import).

## Purpose

Replace the JavaFX monolith with a lightweight, layered desktop app:
- **Frontend (View only):** React + TypeScript UI — renders UI, collects user input, displays backend responses. No business rules, pricing math, or SQL.
- **Rust Backend (Tauri host):** owns application state, authentication/RBAC, business logic, embedded SQLite access, notifications, receipts, and backups via typed IPC commands.
- **Database:** Embedded **SQLite** (single local file, offline-first, zero DB server required).

## Reference Project (Read-Only)

- Local clone: separate read-only directory outside this workspace (e.g., `../DesktopDaintySuds-ref`)
- Upstream: `https://github.com/primooo05/DesktopDaintySuds`
- Rule: strictly **READ-ONLY** in every session. See [AGENTS.md](AGENTS.md).

## Documentation

- [AGENTS.md](AGENTS.md) — rules for AI agents and contributors
- [docs/setup.md](docs/setup.md) — machine-agnostic prerequisites, setup, and dev/test commands
- [docs/architecture.md](docs/architecture.md) — layered architecture, IPC contract, dependency direction, error handling, naming
- [docs/security.md](docs/security.md) — capabilities, validation, secrets, SQL parameterization, auth, and reference security findings
- [docs/migration.md](docs/migration.md) — inventory of the reference project and proposed migration order

## Quick Start

See [docs/setup.md](docs/setup.md) for full prerequisites and agent checklist.

```sh
pnpm install
pnpm tauri dev
```

## License

© 2026 Ryan Salde | Ayla Isabel Ponce | John Eric Malano. All rights reserved. Public for portfolio showcase only.

Published solely to showcase implementation and planned architecture; no license is granted to copy, modify, redistribute, or use this code commercially without written permission from the authors.
