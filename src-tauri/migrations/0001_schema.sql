-- Dainty Suds Tauri — Normalized Embedded SQLite Schema
-- Money values are stored as INTEGER centavos (e.g. 7000 = PHP 70.00). Never REAL.
-- Weights are stored as INTEGER grams (e.g. 5500 = 5.50 kg). Never REAL.
-- Timestamps are ISO-8601 UTC TEXT. Booleans are INTEGER 0/1.
-- Financial & audit tables NEVER use ON DELETE CASCADE.

-- ============================================================
-- Auth & RBAC
-- ============================================================

CREATE TABLE roles (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE CHECK (name IN ('ADMIN', 'CASHIER')),
    description TEXT,
    created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE permissions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    module_name TEXT NOT NULL UNIQUE,
    can_view    INTEGER NOT NULL DEFAULT 0 CHECK (can_view IN (0, 1)),
    can_edit    INTEGER NOT NULL DEFAULT 0 CHECK (can_edit IN (0, 1)),
    can_delete  INTEGER NOT NULL DEFAULT 0 CHECK (can_delete IN (0, 1))
);

CREATE TABLE role_permissions (
    role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE RESTRICT,
    can_view      INTEGER NOT NULL DEFAULT 0 CHECK (can_view IN (0, 1)),
    can_edit      INTEGER NOT NULL DEFAULT 0 CHECK (can_edit IN (0, 1)),
    can_delete    INTEGER NOT NULL DEFAULT 0 CHECK (can_delete IN (0, 1)),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
    first_name    TEXT,
    last_name     TEXT,
    password_hash TEXT NOT NULL, -- Argon2id PHC string only
    role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    last_login_at TEXT,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_users_role_id ON users(role_id);
CREATE INDEX idx_users_is_active ON users(is_active);

-- ============================================================
-- CRM & Loyalty
-- ============================================================

CREATE TABLE customers (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name     TEXT NOT NULL,
    last_name      TEXT NOT NULL,
    middle_name    TEXT,
    phone_number   TEXT NOT NULL UNIQUE,
    address        TEXT,
    email          TEXT COLLATE NOCASE,
    loyalty_points INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
    status         TEXT NOT NULL DEFAULT 'ACTIVE'
                   CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_customers_first_name ON customers(first_name);
CREATE INDEX idx_customers_last_name ON customers(last_name);
CREATE INDEX idx_customers_email ON customers(email);
CREATE INDEX idx_customers_status ON customers(status);

-- ============================================================
-- Catalog, Suppliers & Inventory
-- ============================================================

CREATE TABLE suppliers (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL UNIQUE,
    phone_number TEXT,
    email        TEXT COLLATE NOCASE,
    address      TEXT,
    is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE services (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    code               TEXT NOT NULL UNIQUE,
    display_name       TEXT NOT NULL,
    description        TEXT,
    unit_price_centavos INTEGER NOT NULL CHECK (unit_price_centavos >= 0),
    is_active          INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE products (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    addon_code          TEXT UNIQUE,
    product_name        TEXT NOT NULL UNIQUE,
    category            TEXT
                        CHECK (category IS NULL OR category IN ('DETERGENT', 'FABRIC_CONDITIONER', 'BLEACH', 'FUR_REMOVAL')),
    supplier_id         INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
    cost_centavos       INTEGER NOT NULL DEFAULT 0 CHECK (cost_centavos >= 0),
    unit_price_centavos INTEGER NOT NULL DEFAULT 0 CHECK (unit_price_centavos >= 0),
    quantity            INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    reorder_threshold   INTEGER NOT NULL DEFAULT 10 CHECK (reorder_threshold BETWEEN 0 AND 10000),
    track_stock         INTEGER NOT NULL DEFAULT 1 CHECK (track_stock IN (0, 1)),
    is_addon            INTEGER NOT NULL DEFAULT 0 CHECK (is_addon IN (0, 1)),
    status              TEXT NOT NULL DEFAULT 'AVAILABLE'
                        CHECK (status IN ('AVAILABLE', 'LOW_STOCK', 'OUT_OF_STOCK', 'DISCONTINUED')),
    created_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_products_supplier_id ON products(supplier_id);
CREATE INDEX idx_products_status ON products(status);
CREATE INDEX idx_products_quantity ON products(quantity);
CREATE INDEX idx_products_is_addon ON products(is_addon);

CREATE TABLE inventory_movements (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id   INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    order_id     INTEGER,
    movement_type TEXT NOT NULL
                 CHECK (movement_type IN ('RESTOCK', 'SALE_DEDUCTION', 'ADJUSTMENT', 'RETURN', 'INITIAL')),
    delta_qty    INTEGER NOT NULL,
    old_quantity INTEGER NOT NULL CHECK (old_quantity >= 0),
    new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
    reason       TEXT,
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_inventory_movements_product_id ON inventory_movements(product_id);
CREATE INDEX idx_inventory_movements_user_id ON inventory_movements(user_id);
CREATE INDEX idx_inventory_movements_created_at ON inventory_movements(created_at);

-- ============================================================
-- Orders, Addons & Tracking
-- ============================================================

CREATE TABLE orders (
    id                     INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id            INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    staff_id               INTEGER REFERENCES users(id) ON DELETE SET NULL,
    service_id             INTEGER NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
    service_name_snapshot  TEXT NOT NULL,
    service_price_centavos INTEGER NOT NULL CHECK (service_price_centavos >= 0),
    washing_machine_no     INTEGER CHECK (washing_machine_no IS NULL OR washing_machine_no BETWEEN 1 AND 3),
    garment_type           TEXT CHECK (garment_type IS NULL OR garment_type IN ('HEAVY', 'LIGHT', 'MIXED')),
    rush                   INTEGER NOT NULL DEFAULT 0 CHECK (rush IN (0, 1)),
    delivery_type          TEXT NOT NULL CHECK (delivery_type IN ('DELIVERY', 'PICKUP')),
    payment_type           TEXT NOT NULL CHECK (payment_type IN ('CASH', 'GCASH')),
    discount_type          TEXT NOT NULL DEFAULT 'NONE' CHECK (discount_type IN ('NONE', 'LOYALTY_POINTS')),
    weight_grams           INTEGER NOT NULL CHECK (weight_grams > 0),
    subtotal_centavos      INTEGER NOT NULL CHECK (subtotal_centavos >= 0),
    discount_centavos      INTEGER NOT NULL DEFAULT 0 CHECK (discount_centavos >= 0),
    total_centavos         INTEGER NOT NULL CHECK (total_centavos >= 0),
    receipt_email          TEXT,
    reference_number       TEXT,
    proof_of_payment_path  TEXT,
    order_date             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_orders_customer_id ON orders(customer_id);
CREATE INDEX idx_orders_service_id ON orders(service_id);
CREATE INDEX idx_orders_staff_id ON orders(staff_id);
CREATE INDEX idx_orders_order_date ON orders(order_date);

CREATE TABLE order_addons (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id            INTEGER NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    product_id          INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    addon_name_snapshot TEXT NOT NULL,
    quantity            INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_centavos INTEGER NOT NULL CHECK (unit_price_centavos >= 0),
    total_price_centavos INTEGER NOT NULL CHECK (total_price_centavos >= 0)
);

CREATE INDEX idx_order_addons_order_id ON order_addons(order_id);
CREATE INDEX idx_order_addons_product_id ON order_addons(product_id);

CREATE TABLE order_tracking (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id             INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
    status               TEXT NOT NULL
                         CHECK (status IN ('RECEIVED', 'ONGOING', 'READY_FOR_PICKUP', 'READY_FOR_DELIVERY', 'COMPLETED')),
    remarks              TEXT,
    machine_no           INTEGER CHECK (machine_no IS NULL OR machine_no BETWEEN 1 AND 3),
    estimated_completion TEXT,
    last_updated_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_order_tracking_status ON order_tracking(status);

CREATE TABLE order_tracking_history (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    status     TEXT NOT NULL
               CHECK (status IN ('RECEIVED', 'ONGOING', 'READY_FOR_PICKUP', 'READY_FOR_DELIVERY', 'COMPLETED')),
    remarks    TEXT,
    changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_order_tracking_history_order_id ON order_tracking_history(order_id);
CREATE INDEX idx_order_tracking_history_changed_at ON order_tracking_history(changed_at);

CREATE TABLE order_notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL,
    message    TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_order_notifications_order_id ON order_notifications(order_id);

-- ============================================================
-- Financial Ledger & Loyalty Ledger
-- ============================================================

CREATE TABLE transactions (
    id                    INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id              INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE RESTRICT,
    customer_id           INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    staff_id              INTEGER REFERENCES users(id) ON DELETE SET NULL,
    payment_method        TEXT NOT NULL CHECK (payment_method IN ('CASH', 'GCASH')),
    amount_centavos       INTEGER NOT NULL CHECK (amount_centavos >= 0),
    cost_centavos         INTEGER NOT NULL DEFAULT 0 CHECK (cost_centavos >= 0),
    discount_centavos     INTEGER NOT NULL DEFAULT 0 CHECK (discount_centavos >= 0),
    profit_centavos       INTEGER GENERATED ALWAYS AS (amount_centavos - cost_centavos) STORED,
    loyalty_points_used   INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_used >= 0),
    loyalty_points_earned INTEGER NOT NULL DEFAULT 0 CHECK (loyalty_points_earned >= 0),
    transaction_date      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_transactions_date ON transactions(transaction_date);
CREATE INDEX idx_transactions_customer_id ON transactions(customer_id);
CREATE INDEX idx_transactions_staff_id ON transactions(staff_id);

CREATE TABLE loyalty_ledger (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id   INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    order_id      INTEGER REFERENCES orders(id) ON DELETE RESTRICT,
    points_earned INTEGER NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
    points_used   INTEGER NOT NULL DEFAULT 0 CHECK (points_used >= 0),
    notes         TEXT,
    created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_loyalty_ledger_customer_id ON loyalty_ledger(customer_id);
CREATE INDEX idx_loyalty_ledger_order_id ON loyalty_ledger(order_id);

-- ============================================================
-- Audit Logs & SMS Logs
-- ============================================================

CREATE TABLE audit_logs (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
    actor_name     TEXT NOT NULL,
    actor_role     TEXT NOT NULL CHECK (actor_role IN ('ADMIN', 'CASHIER', 'SYSTEM')),
    category       TEXT NOT NULL CHECK (category IN ('AUTH', 'ACCOUNT', 'INVENTORY', 'ORDER', 'CUSTOMER', 'BACKUP', 'SETTINGS')),
    action         TEXT NOT NULL,
    target_entity  TEXT,
    target_id      INTEGER,
    details        TEXT,
    created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_audit_logs_actor_user_id ON audit_logs(actor_user_id);
CREATE INDEX idx_audit_logs_category ON audit_logs(category);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

CREATE TABLE sms_logs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id      INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    reference_id  TEXT NOT NULL DEFAULT 'LOCAL_TERMUX',
    phone_number  TEXT NOT NULL,
    message       TEXT NOT NULL,
    sms_type      TEXT NOT NULL
                  CHECK (sms_type IN ('READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CUSTOM_NOTIFICATION')),
    provider      TEXT NOT NULL DEFAULT 'TERMUX',
    status        TEXT NOT NULL CHECK (status IN ('SENT', 'FAILED')),
    error_message TEXT,
    sent_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
    sent_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    delivered_at  TEXT
);

CREATE INDEX idx_sms_logs_status ON sms_logs(status);
CREATE INDEX idx_sms_logs_type ON sms_logs(sms_type);
CREATE INDEX idx_sms_logs_sent_at ON sms_logs(sent_at);

-- ============================================================
-- Backup Settings & History (Unified Subsystem)
-- ============================================================

CREATE TABLE backup_settings (
    id                   INTEGER PRIMARY KEY CHECK (id = 1),
    backup_location      TEXT NOT NULL,
    auto_backup_enabled  INTEGER NOT NULL DEFAULT 0 CHECK (auto_backup_enabled IN (0, 1)),
    backup_frequency     TEXT NOT NULL DEFAULT 'DAILY'
                         CHECK (backup_frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'HOURLY', 'NEVER')),
    hourly_interval      INTEGER NOT NULL DEFAULT 6 CHECK (hourly_interval BETWEEN 1 AND 24),
    last_backup_at       TEXT,
    updated_at           TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE backup_history (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp_start TEXT NOT NULL,
    timestamp_end   TEXT,
    status          TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILURE', 'PARTIAL', 'IN_PROGRESS')),
    backup_name     TEXT NOT NULL,
    backup_size     INTEGER CHECK (backup_size IS NULL OR backup_size >= 0),
    file_location   TEXT NOT NULL,
    backup_type     TEXT NOT NULL CHECK (backup_type IN ('MANUAL', 'AUTOMATIC')),
    notes           TEXT
);
