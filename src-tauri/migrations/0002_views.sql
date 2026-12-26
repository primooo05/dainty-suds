-- Dainty Suds Tauri — Read Views
-- Replaces broken V2__view__schema.sql and redundant v3__trigger_schema.sql sync trigger.

CREATE VIEW v_order_tracking_full AS
SELECT
    ot.id,
    ot.order_id,
    ot.machine_no,
    ot.status,
    ot.remarks,
    ot.estimated_completion,
    ot.last_updated_at,
    o.service_name_snapshot AS service_name,
    o.delivery_type,
    o.rush,
    o.order_date,
    c.id AS customer_id,
    TRIM(c.first_name || ' ' || c.last_name) AS customer_name,
    c.phone_number AS customer_phone
FROM order_tracking ot
INNER JOIN orders o ON o.id = ot.order_id
INNER JOIN customers c ON c.id = o.customer_id;

CREATE VIEW v_low_stock_products AS
SELECT
    p.id,
    p.product_name,
    p.category,
    p.quantity,
    p.reorder_threshold,
    p.status,
    s.name AS supplier_name,
    s.phone_number AS supplier_phone
FROM products p
LEFT JOIN suppliers s ON s.id = p.supplier_id
WHERE p.track_stock = 1
  AND p.status != 'DISCONTINUED'
  AND p.quantity <= p.reorder_threshold;
