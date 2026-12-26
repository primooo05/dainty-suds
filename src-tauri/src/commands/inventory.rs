use tauri::State;

use crate::error::ErrorDto;
use crate::models::auth::PermissionModule;
use crate::models::master_data::{
    AdjustStockRequest, CategoryRow, CreateCategoryRequest, CreateProductRequest,
    CreateSupplierRequest, InventoryMovementRow, InventorySummary, LowStockProductRow, ProductRow,
    ServiceRow, SupplierRow, UpdateCategoryRequest, UpdateProductRequest, UpdateServiceRequest,
    UpdateSupplierRequest,
};
use crate::services::auth_service::{self, PermissionAction};
use crate::services::{
    category_service, inventory_service, service_catalog_service, supplier_service,
};
use crate::state::AppState;

// ============================================================
// Product Categories
// ============================================================

#[tauri::command]
pub async fn list_categories(
    state: State<'_, AppState>,
    include_inactive: bool,
) -> Result<Vec<CategoryRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    category_service::list_categories(&state.pool, include_inactive)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn create_category(
    state: State<'_, AppState>,
    request: CreateCategoryRequest,
) -> Result<CategoryRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    category_service::create_category(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn update_category(
    state: State<'_, AppState>,
    request: UpdateCategoryRequest,
) -> Result<CategoryRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    category_service::update_category(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

// ============================================================
// Suppliers
// ============================================================

#[tauri::command]
pub async fn list_suppliers(state: State<'_, AppState>) -> Result<Vec<SupplierRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    supplier_service::list_suppliers(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn create_supplier(
    state: State<'_, AppState>,
    request: CreateSupplierRequest,
) -> Result<SupplierRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    supplier_service::create_supplier(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn update_supplier(
    state: State<'_, AppState>,
    request: UpdateSupplierRequest,
) -> Result<SupplierRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    supplier_service::update_supplier(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

// ============================================================
// Services Catalog
// ============================================================

#[tauri::command]
pub async fn list_services(state: State<'_, AppState>) -> Result<Vec<ServiceRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    service_catalog_service::list_services(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn update_service(
    state: State<'_, AppState>,
    request: UpdateServiceRequest,
) -> Result<ServiceRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    service_catalog_service::update_service(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

// ============================================================
// Products & Stock Adjustments
// ============================================================

#[tauri::command]
pub async fn list_products(
    state: State<'_, AppState>,
    include_discontinued: bool,
) -> Result<Vec<ProductRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    inventory_service::list_products(&state.pool, include_discontinued)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn list_low_stock_products(
    state: State<'_, AppState>,
) -> Result<Vec<LowStockProductRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    inventory_service::list_low_stock_products(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn get_inventory_summary(
    state: State<'_, AppState>,
) -> Result<InventorySummary, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    inventory_service::get_inventory_summary(&state.pool)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn create_product(
    state: State<'_, AppState>,
    request: CreateProductRequest,
) -> Result<ProductRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    inventory_service::create_product(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn update_product(
    state: State<'_, AppState>,
    request: UpdateProductRequest,
) -> Result<ProductRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    inventory_service::update_product(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn adjust_stock(
    state: State<'_, AppState>,
    request: AdjustStockRequest,
) -> Result<ProductRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Edit,
    )
    .await?;
    inventory_service::adjust_stock(&state.pool, &actor, request)
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn discontinue_product(
    state: State<'_, AppState>,
    product_id: i32,
) -> Result<ProductRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Delete,
    )
    .await?;
    inventory_service::discontinue_product(&state.pool, &actor, i64::from(product_id))
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn restore_product(
    state: State<'_, AppState>,
    product_id: i32,
) -> Result<ProductRow, ErrorDto> {
    let actor = auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::Delete,
    )
    .await?;
    inventory_service::restore_product(&state.pool, &actor, i64::from(product_id))
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub async fn list_inventory_movements(
    state: State<'_, AppState>,
    product_id: i32,
    limit: Option<i32>,
) -> Result<Vec<InventoryMovementRow>, ErrorDto> {
    auth_service::require_module_action(
        &state,
        PermissionModule::Inventory,
        PermissionAction::View,
    )
    .await?;
    inventory_service::list_inventory_movements(&state.pool, i64::from(product_id), limit)
        .await
        .map_err(Into::into)
}
