use serde::{Deserialize, Serialize};
use specta::Type;

// ============================================================
// Enums
// ============================================================

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum CustomerStatus {
    Active,
    Inactive,
}

impl CustomerStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Active => "ACTIVE",
            Self::Inactive => "INACTIVE",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "ACTIVE" => Some(Self::Active),
            "INACTIVE" => Some(Self::Inactive),
            _ => None,
        }
    }
}

// ============================================================
// Product Categories (dynamic 1:N lookup table)
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct CategoryRow {
    pub id: i32,
    pub code: String,
    pub display_name: String,
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CreateCategoryRequest {
    pub code: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateCategoryRequest {
    pub id: i32,
    pub display_name: String,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct CategorySummary {
    /// `None` represents uncategorized products (`category_id IS NULL`).
    pub category_id: Option<i32>,
    pub code: String,
    pub display_name: String,
    pub total_qty: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ProductStatus {
    Available,
    LowStock,
    OutOfStock,
    Discontinued,
}

impl ProductStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Available => "AVAILABLE",
            Self::LowStock => "LOW_STOCK",
            Self::OutOfStock => "OUT_OF_STOCK",
            Self::Discontinued => "DISCONTINUED",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "AVAILABLE" => Some(Self::Available),
            "LOW_STOCK" => Some(Self::LowStock),
            "OUT_OF_STOCK" => Some(Self::OutOfStock),
            "DISCONTINUED" => Some(Self::Discontinued),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum MovementType {
    Restock,
    SaleDeduction,
    Adjustment,
    Return,
    Initial,
}

impl MovementType {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Restock => "RESTOCK",
            Self::SaleDeduction => "SALE_DEDUCTION",
            Self::Adjustment => "ADJUSTMENT",
            Self::Return => "RETURN",
            Self::Initial => "INITIAL",
        }
    }

    pub fn from_db_str(value: &str) -> Option<Self> {
        match value {
            "RESTOCK" => Some(Self::Restock),
            "SALE_DEDUCTION" => Some(Self::SaleDeduction),
            "ADJUSTMENT" => Some(Self::Adjustment),
            "RETURN" => Some(Self::Return),
            "INITIAL" => Some(Self::Initial),
            _ => None,
        }
    }
}

// ============================================================
// Suppliers
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct SupplierRow {
    pub id: i32,
    pub name: String,
    pub phone_number: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CreateSupplierRequest {
    pub name: String,
    pub phone_number: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateSupplierRequest {
    pub id: i32,
    pub name: String,
    pub phone_number: Option<String>,
    pub email: Option<String>,
    pub address: Option<String>,
    pub is_active: bool,
}

// ============================================================
// Services Catalog
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct ServiceRow {
    pub id: i32,
    pub code: String,
    pub display_name: String,
    pub description: Option<String>,
    pub unit_price_centavos: i32,
    pub is_active: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateServiceRequest {
    pub id: i32,
    pub display_name: String,
    pub description: Option<String>,
    pub unit_price_centavos: i32,
    pub is_active: bool,
}

// ============================================================
// Products & Inventory Movements
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct ProductRow {
    pub id: i32,
    pub addon_code: Option<String>,
    pub product_name: String,
    pub category_id: Option<i32>,
    pub category_code: Option<String>,
    pub category_name: Option<String>,
    pub supplier_id: Option<i32>,
    pub supplier_name: Option<String>,
    pub supplier_phone: Option<String>,
    pub cost_centavos: i32,
    pub unit_price_centavos: i32,
    pub quantity: i32,
    pub reorder_threshold: i32,
    pub track_stock: bool,
    pub is_addon: bool,
    pub status: ProductStatus,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct LowStockProductRow {
    pub id: i32,
    pub product_name: String,
    pub category_id: Option<i32>,
    pub category_code: Option<String>,
    pub category_name: Option<String>,
    pub quantity: i32,
    pub reorder_threshold: i32,
    pub status: ProductStatus,
    pub supplier_name: Option<String>,
    pub supplier_phone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct InventorySummary {
    pub categories: Vec<CategorySummary>,
    pub low_stock_count: i32,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CreateProductRequest {
    pub product_name: String,
    pub addon_code: Option<String>,
    pub category_id: Option<i32>,
    pub supplier_id: Option<i32>,
    pub cost_centavos: i32,
    pub unit_price_centavos: i32,
    pub quantity: i32,
    pub reorder_threshold: i32,
    pub track_stock: bool,
    pub is_addon: bool,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateProductRequest {
    pub id: i32,
    pub product_name: String,
    pub addon_code: Option<String>,
    pub category_id: Option<i32>,
    pub supplier_id: Option<i32>,
    pub cost_centavos: i32,
    pub unit_price_centavos: i32,
    pub reorder_threshold: i32,
    pub track_stock: bool,
    pub is_addon: bool,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct AdjustStockRequest {
    pub product_id: i32,
    pub movement_type: MovementType,
    /// Positive for stock-in (`RESTOCK`, `RETURN`), negative for deduction (`SALE_DEDUCTION`),
    /// or signed non-zero for `ADJUSTMENT`.
    pub delta_qty: i32,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct InventoryMovementRow {
    pub id: i32,
    pub product_id: i32,
    pub user_id: Option<i32>,
    pub actor_name: Option<String>,
    pub order_id: Option<i32>,
    pub movement_type: MovementType,
    pub delta_qty: i32,
    pub old_quantity: i32,
    pub new_quantity: i32,
    pub reason: Option<String>,
    pub created_at: String,
}

// ============================================================
// Customers & Loyalty Ledger
// ============================================================

#[derive(Debug, Clone, Serialize, Type)]
pub struct CustomerRow {
    pub id: i32,
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub phone_number: String,
    pub address: Option<String>,
    pub email: Option<String>,
    pub loyalty_points: i32,
    pub status: CustomerStatus,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct CustomerSummary {
    pub total_customers: i32,
    pub active_customers: i32,
    pub new_this_month: i32,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct CreateCustomerRequest {
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub phone_number: String,
    pub address: Option<String>,
    pub email: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateCustomerRequest {
    pub id: i32,
    pub first_name: String,
    pub last_name: String,
    pub middle_name: Option<String>,
    pub phone_number: String,
    pub address: Option<String>,
    pub email: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct AdjustLoyaltyRequest {
    pub customer_id: i32,
    /// Signed non-zero delta: positive earns points, negative redeems/deducts.
    pub delta_points: i32,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct LoyaltyLedgerRow {
    pub id: i32,
    pub customer_id: i32,
    pub order_id: Option<i32>,
    pub points_earned: i32,
    pub points_used: i32,
    pub notes: Option<String>,
    pub created_at: String,
}
