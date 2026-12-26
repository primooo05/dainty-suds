use serde::{Deserialize, Serialize};
use specta::Type;

use crate::models::master_data::LowStockProductRow;

// ============================================================
// Dashboard & Forecasting
// ============================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum RevenueGranularity {
    Daily,
    Weekly,
    Monthly,
    Yearly,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ForecastTarget {
    Revenue,
    Customers,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct RevenuePoint {
    pub label: String,
    pub amount_centavos: i32,
    pub order_count: i32,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct TopServiceRow {
    pub service_id: i32,
    pub service_name: String,
    pub order_count: i32,
    pub revenue_centavos: i32,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct DashboardSummary {
    pub total_customers: i32,
    pub total_orders: i32,
    pub total_earnings_centavos: i32,
    pub total_profit_centavos: i32,
    pub total_discount_centavos: i32,
    pub low_stock_count: i32,
    pub low_stock_items: Vec<LowStockProductRow>,
    pub top_services: Vec<TopServiceRow>,
    pub revenue_series: Vec<RevenuePoint>,
    pub granularity: RevenueGranularity,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ForecastPoint {
    pub label: String,
    pub predicted_value: f64,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ForecastResult {
    pub target: ForecastTarget,
    pub granularity: RevenueGranularity,
    pub has_sufficient_data: bool,
    pub historical_points: i32,
    pub slope: f64,
    pub next_value: f64,
    pub points: Vec<ForecastPoint>,
}

// ============================================================
// Pagination & History
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct PageResponse<T> {
    pub items: Vec<T>,
    pub page: i32,
    pub page_size: i32,
    pub total_items: i32,
    pub total_pages: i32,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct HistorySummary {
    pub today_activities: i32,
    pub today_transactions: i32,
    pub today_sms_sent: i32,
    pub total_activities: i32,
    pub total_transactions: i32,
    pub total_sms: i32,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
pub struct TransactionFilter {
    pub search: Option<String>,
    pub payment_method: Option<String>,
    pub status: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct TransactionHistoryRow {
    pub id: i32,
    pub order_id: i32,
    pub customer_name: String,
    pub service_name: String,
    pub amount_centavos: i32,
    pub payment_method: String,
    pub order_status: String,
    pub transaction_date: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct TransactionStats {
    pub total_count: i32,
    pub total_revenue_centavos: i32,
    pub completed_count: i32,
    pub pending_count: i32,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
pub struct AuditLogFilter {
    pub search: Option<String>,
    pub category: Option<String>,
    pub action: Option<String>,
    pub actor_role: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
pub struct SmsLogFilter {
    pub search: Option<String>,
    pub status: Option<String>,
    pub sms_type: Option<String>,
    pub date_from: Option<String>,
    pub date_to: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct SmsLogRow {
    pub id: i32,
    pub order_id: Option<i32>,
    pub recipient_name: Option<String>,
    pub phone_number: String,
    pub message: String,
    pub sms_type: String,
    pub provider: String,
    pub status: String,
    pub error_message: Option<String>,
    pub sent_at: String,
    pub delivered_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct SmsStats {
    pub total_count: i32,
    pub sent_count: i32,
    pub failed_count: i32,
    pub unique_recipients: i32,
    pub success_rate: f64,
}
