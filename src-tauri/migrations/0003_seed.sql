-- Dainty Suds Tauri — Reference Seed Data (Zero passwords/secrets!)
-- Prices stored as INTEGER centavos (e.g. 7000 = PHP 70.00).

-- Roles
INSERT OR IGNORE INTO roles (name, description) VALUES
    ('ADMIN', 'Full system access including accounts, inventory, history, dashboard, and backups'),
    ('CASHIER', 'POS cashier, customer management, and order tracking access');

-- Module permissions
INSERT OR IGNORE INTO permissions (module_name, can_view, can_edit, can_delete) VALUES
    ('DASHBOARD', 1, 0, 0),
    ('CASHIER', 1, 1, 0),
    ('CUSTOMERS', 1, 1, 0),
    ('TRACKING', 1, 1, 0),
    ('INVENTORY', 1, 1, 1),
    ('HISTORY', 1, 0, 0),
    ('SETTINGS', 1, 1, 1);

-- Role-permission defaults: ADMIN gets full access to all modules
INSERT OR IGNORE INTO role_permissions (role_id, permission_id, can_view, can_edit, can_delete)
SELECT r.id, p.id, 1, 1, 1
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'ADMIN';

-- CASHIER gets POS, CRM, and Order Tracking access only
INSERT OR IGNORE INTO role_permissions (role_id, permission_id, can_view, can_edit, can_delete)
SELECT r.id, p.id, 1, 1, 0
FROM roles r
CROSS JOIN permissions p
WHERE r.name = 'CASHIER'
  AND p.module_name IN ('CASHIER', 'CUSTOMERS', 'TRACKING');

-- Default services catalog (editable in DB)
INSERT OR IGNORE INTO services (code, display_name, description, unit_price_centavos, is_active) VALUES
    ('WASH_ONLY', 'Wash Only', 'Machine wash service', 7000, 1),
    ('DRY_ONLY', 'Dry Only', 'Machine dry service', 7000, 1),
    ('FOLD_ONLY', 'Fold Only', 'Laundry folding service', 3500, 1),
    ('FULL_SERVICE', 'Full Service', 'Wash, dry, and fold service', 17500, 1);

-- Default addons catalog (editable in DB; EXTRA_WASH_DRY is non-stocked service addon)
INSERT OR IGNORE INTO products (addon_code, product_name, category, cost_centavos, unit_price_centavos, quantity, reorder_threshold, track_stock, is_addon, status) VALUES
    ('LIQUID_DETERGENT', 'Liquid Detergent', 'DETERGENT', 0, 1500, 0, 10, 1, 1, 'OUT_OF_STOCK'),
    ('FABRIC_CONDITIONER', 'Fabric Conditioner', 'FABRIC_CONDITIONER', 0, 1500, 0, 10, 1, 1, 'OUT_OF_STOCK'),
    ('ZONROX_COLOR_SAFE', 'Zonrox Color Safe', 'BLEACH', 0, 1000, 0, 10, 1, 1, 'OUT_OF_STOCK'),
    ('FUR_REMOVAL', 'Fur Removal', 'FUR_REMOVAL', 0, 3000, 0, 10, 1, 1, 'OUT_OF_STOCK'),
    ('EXTRA_WASH_DRY', 'Extra Wash/Dry', NULL, 0, 2000, 0, 0, 0, 1, 'AVAILABLE'),
    ('BLEACH', 'Bleach', 'BLEACH', 0, 1000, 0, 10, 1, 1, 'OUT_OF_STOCK');

-- Default backup settings row (location resolved to OS app data backup dir on first save/run)
INSERT OR IGNORE INTO backup_settings (id, backup_location, auto_backup_enabled, backup_frequency, hourly_interval)
VALUES (1, '', 0, 'DAILY', 6);
