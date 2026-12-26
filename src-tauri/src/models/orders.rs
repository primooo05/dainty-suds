use serde::{Deserialize, Serialize};
use specta::Type;

use crate::models::master_data::ServiceRow;

// ============================================================
// Enums
// ============================================================

/// Order lifecycle: `RECEIVED -> ONGOING -> READY_FOR_PICKUP | READY_FOR_DELIVERY -> COMPLETED`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum OrderStatus {
    Received,
    Ongoing,
    ReadyForPickup,
    ReadyForDelivery,
    Completed,
}

impl OrderStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Received => "RECEIVED",
            Self::Ongoing => "ONGOING",
            Self::ReadyForPickup => "READY_FOR_PICKUP",
            Self::ReadyForDelivery => "READY_FOR_DELIVERY",
            Self::Completed => "COMPLETED",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "RECEIVED" => Some(Self::Received),
            "ONGOING" => Some(Self::Ongoing),
            "READY_FOR_PICKUP" => Some(Self::ReadyForPickup),
            "READY_FOR_DELIVERY" => Some(Self::ReadyForDelivery),
            "COMPLETED" => Some(Self::Completed),
            _ => None,
        }
    }

    /// Single source of truth for legal transitions (mirrors reference `OrderStatus.nextAllowedStatuses`).
    pub fn next_allowed(self) -> &'static [OrderStatus] {
        match self {
            Self::Received => &[Self::Ongoing],
            Self::Ongoing => &[Self::ReadyForPickup, Self::ReadyForDelivery],
            Self::ReadyForPickup | Self::ReadyForDelivery => &[Self::Completed],
            Self::Completed => &[],
        }
    }

    pub fn is_final(self) -> bool {
        self == Self::Completed
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum DeliveryType {
    Delivery,
    Pickup,
}

impl DeliveryType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Delivery => "DELIVERY",
            Self::Pickup => "PICKUP",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "DELIVERY" => Some(Self::Delivery),
            "PICKUP" => Some(Self::Pickup),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum PaymentType {
    Cash,
    Gcash,
}

impl PaymentType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Cash => "CASH",
            Self::Gcash => "GCASH",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum GarmentType {
    Heavy,
    Light,
    Mixed,
}

impl GarmentType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Heavy => "HEAVY",
            Self::Light => "LIGHT",
            Self::Mixed => "MIXED",
        }
    }
}

// ============================================================
// Cashier (POS)
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct AddonOption {
    pub id: i32,
    pub addon_code: Option<String>,
    pub name: String,
    pub unit_price_centavos: i32,
    pub track_stock: bool,
    pub quantity: i32,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct CashierCatalog {
    pub services: Vec<ServiceRow>,
    pub addons: Vec<AddonOption>,
    pub occupied_machines: Vec<i32>,
    pub machine_numbers: Vec<i32>,
    pub rush_fee_centavos: i32,
    pub max_weight_grams: i32,
    pub max_addon_qty: i32,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct OrderAddonInput {
    pub product_id: i32,
    pub quantity: i32,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct OrderQuoteRequest {
    /// Existing customer (for loyalty balance / earn preview). `None` for walk-in new customers.
    pub customer_id: Option<i32>,
    pub service_id: i32,
    pub rush: bool,
    pub use_loyalty_points: bool,
    pub addons: Vec<OrderAddonInput>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct QuoteAddonLine {
    pub product_id: i32,
    pub name: String,
    pub quantity: i32,
    pub unit_price_centavos: i32,
    pub total_price_centavos: i32,
}

/// Server-computed price breakdown. Frontend renders only; never recomputes.
#[derive(Debug, Clone, Serialize, Type)]
pub struct OrderQuote {
    pub service_name: String,
    pub service_price_centavos: i32,
    pub addon_lines: Vec<QuoteAddonLine>,
    pub addons_total_centavos: i32,
    pub rush_fee_centavos: i32,
    pub subtotal_centavos: i32,
    pub loyalty_points_available: i32,
    pub loyalty_points_used: i32,
    pub discount_centavos: i32,
    pub total_centavos: i32,
    pub loyalty_points_earned: i32,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CheckoutCustomerInput {
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub phone_number: String,
    pub email: Option<String>,
    pub address: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CreateOrderRequest {
    pub customer: CheckoutCustomerInput,
    pub service_id: i32,
    pub weight_grams: i32,
    pub garment_type: Option<GarmentType>,
    pub washing_machine_no: i32,
    pub rush: bool,
    pub delivery_type: DeliveryType,
    pub payment_type: PaymentType,
    pub use_loyalty_points: bool,
    pub addons: Vec<OrderAddonInput>,
    pub reference_number: Option<String>,
    pub receipt_email: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct CreatedOrder {
    pub order_id: i32,
    pub customer_id: i32,
    pub customer_name: String,
    pub customer_created: bool,
    pub quote: OrderQuote,
    pub new_loyalty_balance: i32,
    pub status: OrderStatus,
    pub order_date: String,
}

// ============================================================
// Order Tracking
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct TrackedOrderRow {
    pub order_id: i32,
    pub status: OrderStatus,
    pub remarks: Option<String>,
    pub machine_no: Option<i32>,
    pub service_name: String,
    pub delivery_type: DeliveryType,
    pub rush: bool,
    pub total_centavos: i32,
    pub order_date: String,
    pub last_updated_at: String,
    pub customer_id: i32,
    pub customer_name: String,
    pub customer_phone: String,
    pub allowed_next: Vec<OrderStatus>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct TrackingHistoryRow {
    pub id: i32,
    pub order_id: i32,
    pub status: OrderStatus,
    pub remarks: Option<String>,
    pub changed_by: Option<i32>,
    pub changed_by_name: Option<String>,
    pub changed_at: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateOrderStatusRequest {
    pub order_id: i32,
    pub next_status: OrderStatus,
    pub remarks: Option<String>,
}
