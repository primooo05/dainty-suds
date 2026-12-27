-- Speed up dashboard customer-growth range scans (dashboard_repo::get_customer_series).
CREATE INDEX IF NOT EXISTS idx_customers_created_at ON customers(created_at);
