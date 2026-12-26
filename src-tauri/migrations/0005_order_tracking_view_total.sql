-- Include orders.total_centavos directly in v_order_tracking_full so tracking queries
-- no longer need to re-join the orders table.

DROP VIEW IF EXISTS v_order_tracking_full;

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
    o.total_centavos,
    o.order_date,
    c.id AS customer_id,
    TRIM(c.first_name || ' ' || c.last_name) AS customer_name,
    c.phone_number AS customer_phone
FROM order_tracking ot
INNER JOIN orders o ON o.id = ot.order_id
INNER JOIN customers c ON c.id = o.customer_id;
