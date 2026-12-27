-- Additional composite indexes for hot query paths.
CREATE INDEX IF NOT EXISTS idx_order_tracking_status_updated
    ON order_tracking(status, last_updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_customer_service_date
    ON orders(customer_id, service_id, order_date);

CREATE INDEX IF NOT EXISTS idx_sms_logs_status_sent_at
    ON sms_logs(status, sent_at);
