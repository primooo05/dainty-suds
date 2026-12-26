-- Dynamic 1:N product categories lookup table (replaces fixed 4-value enum usage).
-- Never hard-deletes categories; soft-deactivate via is_active = 0.
-- Keeps legacy products.category column nullable to avoid table rebuild inside migration tx.

CREATE TABLE product_categories (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    code         TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL UNIQUE,
    is_active    INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO product_categories (code, display_name, is_active) VALUES
    ('DETERGENT', 'Detergents', 1),
    ('FABRIC_CONDITIONER', 'Fabcons', 1),
    ('BLEACH', 'Bleach', 1),
    ('FUR_REMOVAL', 'Fur Removal', 1);

ALTER TABLE products ADD COLUMN category_id INTEGER REFERENCES product_categories(id) ON DELETE SET NULL;
CREATE INDEX idx_products_category_id ON products(category_id);

UPDATE products
SET category_id = (
    SELECT pc.id FROM product_categories pc WHERE pc.code = products.category
)
WHERE category IS NOT NULL;

DROP VIEW IF EXISTS v_low_stock_products;
CREATE VIEW v_low_stock_products AS
SELECT
    p.id,
    p.product_name,
    p.category_id,
    pc.code AS category_code,
    pc.display_name AS category_name,
    p.quantity,
    p.reorder_threshold,
    p.status,
    s.name AS supplier_name,
    s.phone_number AS supplier_phone
FROM products p
LEFT JOIN product_categories pc ON pc.id = p.category_id
LEFT JOIN suppliers s ON s.id = p.supplier_id
WHERE p.track_stock = 1
  AND p.status != 'DISCONTINUED'
  AND p.quantity <= p.reorder_threshold;
