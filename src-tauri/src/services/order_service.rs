use std::collections::{HashMap, HashSet};

use sqlx::{SqliteConnection, SqlitePool};

use crate::error::AppError;
use crate::models::auth::Session;
use crate::models::master_data::{
    CustomerRow, CustomerStatus, MovementType, ProductStatus, ServiceRow,
};
use crate::models::orders::{
    CashierCatalog, CheckoutCustomerInput, CreateOrderRequest, CreatedOrder, OrderAddonInput,
    OrderQuote, OrderQuoteRequest, OrderStatus, PaymentType, QuoteAddonLine,
};
use crate::repositories::{
    audit_log_repo::{self, NewAuditLog},
    checked_i32, customer_repo,
    order_repo::{self, NewOrder, NewTransaction},
    product_repo, service_repo, tracking_repo,
};
use crate::services::validation::{
    clean_optional, validate_optional_email, validate_phone, validate_required,
};

/// Flat rush surcharge (reference `CashierController.recalcSubtotal`: +PHP 50.00).
pub const RUSH_FEE_CENTAVOS: i64 = 5_000;
/// 1 loyalty point = PHP 1.00 discount (reference `LoyaltyPointsService.DISCOUNT_PER_POINT`).
pub const CENTAVOS_PER_LOYALTY_POINT: i64 = 100;
/// Max load per order (reference cashier weight field: 10.0 kg).
pub const MAX_WEIGHT_GRAMS: i32 = 10_000;
/// Washing machines `WM_1..WM_3`.
pub const MACHINE_NUMBERS: [i32; 3] = [1, 2, 3];
const MAX_ADDON_QTY: i32 = 20;
const GCASH_REFERENCE_LEN: usize = 13;

/// Catalog-priced addon line loaded from the DB (never from the client).
#[derive(Debug, Clone)]
pub struct PricedAddon {
    pub product_id: i64,
    pub name: String,
    pub quantity: i64,
    pub unit_price_centavos: i64,
    pub cost_centavos: i64,
    pub track_stock: bool,
}

fn to_i32(value: i64) -> Result<i32, AppError> {
    checked_i32(value, "total")
}

fn too_large() -> AppError {
    AppError::Validation {
        field: "total".to_string(),
        message: "Order amount is too large.".to_string(),
    }
}

/// Pure pricing rule (integer centavos, no floating point):
/// `subtotal = service + Σ(addon unit × qty) + rush`; loyalty redeems whole points up to
/// `min(balance, subtotal / 1 peso)`; +1 point earned when `total > 0` and the customer has not
/// already availed the same service today.
pub fn compute_quote(
    service: &ServiceRow,
    addons: &[PricedAddon],
    rush: bool,
    loyalty_balance: i64,
    use_loyalty_points: bool,
    same_service_today: bool,
) -> Result<OrderQuote, AppError> {
    let service_price = i64::from(service.unit_price_centavos);
    let mut addon_lines = Vec::with_capacity(addons.len());
    let mut addons_total: i64 = 0;
    for a in addons {
        let line_total = a
            .unit_price_centavos
            .checked_mul(a.quantity)
            .ok_or_else(too_large)?;
        addons_total = addons_total.checked_add(line_total).ok_or_else(too_large)?;
        addon_lines.push(QuoteAddonLine {
            product_id: to_i32(a.product_id)?,
            name: a.name.clone(),
            quantity: to_i32(a.quantity)?,
            unit_price_centavos: to_i32(a.unit_price_centavos)?,
            total_price_centavos: to_i32(line_total)?,
        });
    }

    let rush_fee = if rush { RUSH_FEE_CENTAVOS } else { 0 };
    let subtotal = service_price
        .checked_add(addons_total)
        .and_then(|v| v.checked_add(rush_fee))
        .ok_or_else(too_large)?;

    let balance = loyalty_balance.max(0);
    let points_used = if use_loyalty_points {
        balance.min(subtotal / CENTAVOS_PER_LOYALTY_POINT)
    } else {
        0
    };
    let discount = points_used * CENTAVOS_PER_LOYALTY_POINT;
    let total = subtotal - discount;
    let points_earned = i64::from(total > 0 && !same_service_today);

    Ok(OrderQuote {
        service_name: service.display_name.clone(),
        service_price_centavos: to_i32(service_price)?,
        addon_lines,
        addons_total_centavos: to_i32(addons_total)?,
        rush_fee_centavos: to_i32(rush_fee)?,
        subtotal_centavos: to_i32(subtotal)?,
        loyalty_points_available: to_i32(balance)?,
        loyalty_points_used: to_i32(points_used)?,
        discount_centavos: to_i32(discount)?,
        total_centavos: to_i32(total)?,
        loyalty_points_earned: to_i32(points_earned)?,
    })
}

/// Validates addon inputs: quantity `1..=20`, no duplicate products.
fn validate_addon_inputs(inputs: &[OrderAddonInput]) -> Result<(), AppError> {
    let mut seen = HashSet::new();
    for a in inputs {
        if !(1..=MAX_ADDON_QTY).contains(&a.quantity) {
            return Err(AppError::Validation {
                field: "addons".to_string(),
                message: format!("Addon quantity must be between 1 and {MAX_ADDON_QTY}."),
            });
        }
        if !seen.insert(a.product_id) {
            return Err(AppError::Validation {
                field: "addons".to_string(),
                message: "Each addon may only appear once per order.".to_string(),
            });
        }
    }
    Ok(())
}

async fn load_active_service(
    conn: &mut SqliteConnection,
    service_id: i32,
) -> Result<ServiceRow, AppError> {
    let service = service_repo::find_service_by_id(&mut *conn, i64::from(service_id))
        .await?
        .ok_or_else(|| AppError::NotFound {
            entity: "Service".to_string(),
        })?;
    if !service.is_active {
        return Err(AppError::Validation {
            field: "service_id".to_string(),
            message: format!("Service '{}' is not available.", service.display_name),
        });
    }
    Ok(service)
}

/// Bulk-loads catalog prices for all addons in one query (no N+1).
/// When `check_stock` is true, rejects lines exceeding current stock (quote preview).
/// Checkout relies on the atomic CAS deduction instead.
async fn load_priced_addons(
    conn: &mut SqliteConnection,
    inputs: &[OrderAddonInput],
    check_stock: bool,
) -> Result<Vec<PricedAddon>, AppError> {
    validate_addon_inputs(inputs)?;
    if inputs.is_empty() {
        return Ok(Vec::new());
    }
    let ids: Vec<i64> = inputs.iter().map(|i| i64::from(i.product_id)).collect();
    let products: HashMap<i32, _> = product_repo::find_products_by_ids(&mut *conn, &ids)
        .await?
        .into_iter()
        .map(|p| (p.id, p))
        .collect();

    let mut priced = Vec::with_capacity(inputs.len());
    for input in inputs {
        let product = products
            .get(&input.product_id)
            .ok_or_else(|| AppError::NotFound {
                entity: "Addon".to_string(),
            })?;
        if !product.is_addon || product.status == ProductStatus::Discontinued {
            return Err(AppError::Validation {
                field: "addons".to_string(),
                message: format!("'{}' is not available as an addon.", product.product_name),
            });
        }
        if check_stock && product.track_stock && product.quantity < input.quantity {
            return Err(AppError::Validation {
                field: "addons".to_string(),
                message: format!(
                    "{} only has {} item(s) left in stock (requested: {}).",
                    product.product_name, product.quantity, input.quantity
                ),
            });
        }
        priced.push(PricedAddon {
            product_id: i64::from(product.id),
            name: product.product_name.clone(),
            quantity: i64::from(input.quantity),
            unit_price_centavos: i64::from(product.unit_price_centavos),
            cost_centavos: i64::from(product.cost_centavos),
            track_stock: product.track_stock,
        });
    }
    Ok(priced)
}

/// Shared pricing preparation for both quote preview and checkout.
#[allow(clippy::too_many_arguments)]
async fn prepare_quote(
    conn: &mut SqliteConnection,
    customer_id: Option<i64>,
    loyalty_balance: i64,
    service_id: i32,
    addon_inputs: &[OrderAddonInput],
    rush: bool,
    use_loyalty_points: bool,
    check_stock: bool,
) -> Result<(ServiceRow, Vec<PricedAddon>, OrderQuote), AppError> {
    let service = load_active_service(&mut *conn, service_id).await?;
    let addons = load_priced_addons(&mut *conn, addon_inputs, check_stock).await?;
    let same_today = match customer_id {
        Some(cid) => {
            order_repo::count_same_service_today(&mut *conn, cid, i64::from(service.id)).await? > 0
        }
        None => false,
    };
    let quote = compute_quote(
        &service,
        &addons,
        rush,
        loyalty_balance,
        use_loyalty_points,
        same_today,
    )?;
    Ok((service, addons, quote))
}

fn validate_reference_number(
    payment_type: PaymentType,
    raw: Option<&str>,
) -> Result<Option<String>, AppError> {
    match payment_type {
        PaymentType::Cash => Ok(None),
        PaymentType::Gcash => {
            let cleaned = clean_optional(raw).unwrap_or_default();
            if cleaned.len() != GCASH_REFERENCE_LEN || !cleaned.chars().all(|c| c.is_ascii_digit())
            {
                return Err(AppError::Validation {
                    field: "reference_number".to_string(),
                    message: "GCash reference number must be exactly 13 digits.".to_string(),
                });
            }
            Ok(Some(cleaned))
        }
    }
}

// ============================================================
// Public service API
// ============================================================

pub async fn get_cashier_catalog(pool: &SqlitePool) -> Result<CashierCatalog, AppError> {
    let services = service_repo::list_active_services(pool).await?;
    let addons = order_repo::list_addon_options(pool).await?;
    let occupied = order_repo::list_occupied_machines(pool).await?;

    Ok(CashierCatalog {
        services,
        addons,
        occupied_machines: occupied.into_iter().map(|m| m as i32).collect(),
        machine_numbers: MACHINE_NUMBERS.to_vec(),
        rush_fee_centavos: RUSH_FEE_CENTAVOS as i32,
        max_weight_grams: MAX_WEIGHT_GRAMS,
        max_addon_qty: MAX_ADDON_QTY,
    })
}

pub async fn find_customer_by_phone(
    pool: &SqlitePool,
    phone_number: &str,
) -> Result<Option<CustomerRow>, AppError> {
    let phone = validate_phone(phone_number, true)?;
    customer_repo::find_customer_by_phone(pool, &phone).await
}

pub async fn calculate_order_quote(
    pool: &SqlitePool,
    req: OrderQuoteRequest,
) -> Result<OrderQuote, AppError> {
    let mut conn = pool.acquire().await?;
    let (customer_id, balance) = match req.customer_id {
        Some(cid) => {
            let customer = customer_repo::find_customer_by_id(&mut *conn, i64::from(cid))
                .await?
                .ok_or_else(|| AppError::NotFound {
                    entity: "Customer".to_string(),
                })?;
            (Some(i64::from(cid)), i64::from(customer.loyalty_points))
        }
        None => (None, 0),
    };
    let (_, _, quote) = prepare_quote(
        &mut conn,
        customer_id,
        balance,
        req.service_id,
        &req.addons,
        req.rush,
        req.use_loyalty_points,
        true,
    )
    .await?;
    Ok(quote)
}

struct ValidatedOrderInput {
    phone: String,
    customer_email: Option<String>,
    receipt_email: Option<String>,
    reference_number: Option<String>,
}

fn validate_order_input(req: &CreateOrderRequest) -> Result<ValidatedOrderInput, AppError> {
    let phone = validate_phone(&req.customer.phone_number, true)?;
    let customer_email = validate_optional_email(req.customer.email.as_deref())?;
    let receipt_email = validate_optional_email(req.receipt_email.as_deref())?;
    if !(1..=MAX_WEIGHT_GRAMS).contains(&req.weight_grams) {
        return Err(AppError::Validation {
            field: "weight_grams".to_string(),
            message: format!(
                "Weight must be greater than 0 and at most {:.1} kg.",
                f64::from(MAX_WEIGHT_GRAMS) / 1000.0
            ),
        });
    }
    if !MACHINE_NUMBERS.contains(&req.washing_machine_no) {
        return Err(AppError::Validation {
            field: "washing_machine_no".to_string(),
            message: "Please select a valid washing machine.".to_string(),
        });
    }
    let reference_number =
        validate_reference_number(req.payment_type, req.reference_number.as_deref())?;
    Ok(ValidatedOrderInput {
        phone,
        customer_email,
        receipt_email,
        reference_number,
    })
}

async fn resolve_or_create_customer(
    conn: &mut SqliteConnection,
    input: &CheckoutCustomerInput,
    phone: &str,
    email: Option<&str>,
) -> Result<(CustomerRow, bool), AppError> {
    if let Some(existing) = customer_repo::find_customer_by_phone(&mut *conn, phone).await? {
        if existing.status == CustomerStatus::Inactive {
            return Err(AppError::Conflict {
                message: "This customer is inactive. Reactivate them in Customers first."
                    .to_string(),
            });
        }
        return Ok((existing, false));
    }
    let first_name = validate_required("first_name", &input.first_name, "First name is required.")?;
    let last_name = validate_required("last_name", &input.last_name, "Last name is required.")?;
    let middle_name = clean_optional(input.middle_name.as_deref());
    let address = clean_optional(input.address.as_deref());
    let id = customer_repo::insert_customer(
        &mut *conn,
        &first_name,
        &last_name,
        middle_name.as_deref(),
        phone,
        address.as_deref(),
        email,
    )
    .await?;
    let created = customer_repo::find_customer_by_id(&mut *conn, id)
        .await?
        .ok_or_else(|| AppError::Internal("customer vanished after insert".into()))?;
    Ok((created, true))
}

async fn deduct_addon_stock(
    conn: &mut SqliteConnection,
    order_id: i64,
    staff_id: i64,
    addons: &[PricedAddon],
    order_note: &str,
) -> Result<i64, AppError> {
    let mut cost_total: i64 = 0;
    for a in addons {
        let line_total = a
            .unit_price_centavos
            .checked_mul(a.quantity)
            .ok_or_else(too_large)?;
        order_repo::insert_order_addon(
            &mut *conn,
            order_id,
            a.product_id,
            &a.name,
            a.quantity,
            a.unit_price_centavos,
            line_total,
        )
        .await?;
        let line_cost = a
            .cost_centavos
            .checked_mul(a.quantity)
            .ok_or_else(too_large)?;
        cost_total = cost_total.checked_add(line_cost).ok_or_else(too_large)?;

        if a.track_stock {
            let Some((old_qty, new_qty)) =
                product_repo::atomic_adjust_stock(&mut *conn, a.product_id, -a.quantity).await?
            else {
                return Err(AppError::Conflict {
                    message: format!("Insufficient stock for '{}'.", a.name),
                });
            };
            product_repo::insert_inventory_movement(
                &mut *conn,
                a.product_id,
                Some(staff_id),
                Some(order_id),
                MovementType::SaleDeduction,
                -a.quantity,
                old_qty,
                new_qty,
                Some(order_note),
            )
            .await?;
        }
    }
    Ok(cost_total)
}

async fn apply_loyalty(
    conn: &mut SqliteConnection,
    customer_id: i64,
    order_id: i64,
    current_balance: i64,
    points_used: i64,
    points_earned: i64,
    order_note: &str,
) -> Result<i64, AppError> {
    let mut new_balance = current_balance;
    if points_used > 0 {
        new_balance = customer_repo::atomic_adjust_loyalty(&mut *conn, customer_id, -points_used)
            .await?
            .ok_or_else(|| AppError::Conflict {
                message: "Customer loyalty balance changed. Please recalculate.".to_string(),
            })?;
    }
    if points_earned > 0 {
        new_balance = customer_repo::atomic_adjust_loyalty(&mut *conn, customer_id, points_earned)
            .await?
            .ok_or_else(|| AppError::Internal("loyalty earn update failed".into()))?;
    }
    if points_used > 0 || points_earned > 0 {
        customer_repo::insert_loyalty_ledger(
            &mut *conn,
            customer_id,
            Some(order_id),
            points_earned,
            points_used,
            Some(order_note),
        )
        .await?;
    }
    Ok(new_balance)
}

#[allow(clippy::too_many_arguments)]
async fn record_tracking_and_audit(
    conn: &mut SqliteConnection,
    actor: &Session,
    order_id: i64,
    customer_name: &str,
    service_name: &str,
    machine_no: i32,
    total_centavos: i32,
    discount_centavos: i32,
) -> Result<(), AppError> {
    let staff_id = i64::from(actor.user_id);
    tracking_repo::insert_tracking(
        &mut *conn,
        order_id,
        OrderStatus::Received,
        Some(i64::from(machine_no)),
    )
    .await?;
    tracking_repo::insert_history(
        &mut *conn,
        order_id,
        OrderStatus::Received,
        Some("Order created"),
        Some(staff_id),
    )
    .await?;
    tracking_repo::insert_notification(
        &mut *conn,
        order_id,
        OrderStatus::Received.as_str(),
        &format!("Order #{order_id} received for {customer_name}."),
    )
    .await?;

    let total_php = total_centavos as f64 / 100.0;
    let discount_php = discount_centavos as f64 / 100.0;
    let details = format!(
        "Order #{order_id} for '{customer_name}' ({service_name}): total=₱{total_php:.2}, discount=₱{discount_php:.2}, machine=WM {machine_no}"
    );
    audit_log_repo::insert_audit_log_exec(
        &mut *conn,
        NewAuditLog {
            actor_user_id: Some(staff_id),
            actor_name: &actor.display_name,
            actor_role: actor.role.as_str(),
            category: "ORDER",
            action: "ORDER_CREATED",
            target_entity: Some("orders"),
            target_id: Some(order_id),
            details: Some(&details),
        },
    )
    .await?;
    Ok(())
}

/// Atomic checkout: customer lookup/creation, order + addons, stock deduction + movements,
/// loyalty redemption/earning + ledger, financial transaction, tracking snapshot + history,
/// and audit log are committed together or not at all.
pub async fn create_order(
    pool: &SqlitePool,
    actor: &Session,
    req: CreateOrderRequest,
) -> Result<CreatedOrder, AppError> {
    let input = validate_order_input(&req)?;
    let staff_id = i64::from(actor.user_id);
    let mut tx = pool.begin_with("BEGIN IMMEDIATE").await?;

    let (customer, customer_created) = resolve_or_create_customer(
        &mut tx,
        &req.customer,
        &input.phone,
        input.customer_email.as_deref(),
    )
    .await?;
    let customer_id = i64::from(customer.id);
    let customer_name = format!("{} {}", customer.first_name, customer.last_name);

    let occupied = order_repo::list_occupied_machines(&mut *tx).await?;
    if occupied.contains(&i64::from(req.washing_machine_no)) {
        return Err(AppError::Conflict {
            message: format!(
                "Washing machine {} is currently occupied.",
                req.washing_machine_no
            ),
        });
    }

    let (service, addons, quote) = prepare_quote(
        &mut tx,
        Some(customer_id),
        i64::from(customer.loyalty_points),
        req.service_id,
        &req.addons,
        req.rush,
        req.use_loyalty_points,
        false,
    )
    .await?;

    let receipt_email = input.receipt_email.or_else(|| customer.email.clone());
    let discount_type = if quote.loyalty_points_used > 0 {
        "LOYALTY_POINTS"
    } else {
        "NONE"
    };

    let (order_id, order_date) = order_repo::insert_order(
        &mut *tx,
        NewOrder {
            customer_id,
            staff_id,
            service_id: i64::from(service.id),
            service_name_snapshot: &service.display_name,
            service_price_centavos: i64::from(quote.service_price_centavos),
            washing_machine_no: i64::from(req.washing_machine_no),
            garment_type: req.garment_type.map(|g| g.as_str()),
            rush: req.rush,
            delivery_type: req.delivery_type.as_str(),
            payment_type: req.payment_type.as_str(),
            discount_type,
            weight_grams: i64::from(req.weight_grams),
            subtotal_centavos: i64::from(quote.subtotal_centavos),
            discount_centavos: i64::from(quote.discount_centavos),
            total_centavos: i64::from(quote.total_centavos),
            receipt_email: receipt_email.as_deref(),
            reference_number: input.reference_number.as_deref(),
        },
    )
    .await?;

    let order_note = format!("Order #{order_id}");
    let cost_total = deduct_addon_stock(&mut tx, order_id, staff_id, &addons, &order_note).await?;
    let points_used = i64::from(quote.loyalty_points_used);
    let points_earned = i64::from(quote.loyalty_points_earned);
    let new_balance = apply_loyalty(
        &mut tx,
        customer_id,
        order_id,
        i64::from(customer.loyalty_points),
        points_used,
        points_earned,
        &order_note,
    )
    .await?;

    order_repo::insert_transaction(
        &mut *tx,
        NewTransaction {
            order_id,
            customer_id,
            staff_id,
            payment_method: req.payment_type.as_str(),
            amount_centavos: i64::from(quote.total_centavos),
            cost_centavos: cost_total,
            discount_centavos: i64::from(quote.discount_centavos),
            loyalty_points_used: points_used,
            loyalty_points_earned: points_earned,
        },
    )
    .await?;

    record_tracking_and_audit(
        &mut tx,
        actor,
        order_id,
        &customer_name,
        &service.display_name,
        req.washing_machine_no,
        quote.total_centavos,
        quote.discount_centavos,
    )
    .await?;

    tx.commit().await?;

    Ok(CreatedOrder {
        order_id: to_i32(order_id)?,
        customer_id: customer.id,
        customer_name,
        customer_created,
        quote,
        new_loyalty_balance: to_i32(new_balance)?,
        status: OrderStatus::Received,
        order_date,
    })
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::models::auth::{PermissionModule, Role};
    use crate::models::orders::{CheckoutCustomerInput, DeliveryType};
    use crate::services::auth_service::{self, PermissionAction};
    use crate::state::{AppConfig, AppState};
    use std::path::PathBuf;

    pub(crate) const FULL_SERVICE_ID: i32 = 4;
    pub(crate) const LIQUID_DETERGENT_ID: i32 = 1;
    pub(crate) const EXTRA_WASH_DRY_ID: i32 = 5;
    pub(crate) const BLEACH_ID: i32 = 6;

    pub(crate) async fn seed_admin(pool: &SqlitePool) -> Session {
        crate::db::seed_admin_session(pool).await
    }

    pub(crate) async fn set_stock(pool: &SqlitePool, product_id: i32, qty: i64) {
        sqlx::query("UPDATE products SET quantity = ?1, status = 'AVAILABLE' WHERE id = ?2")
            .bind(qty)
            .bind(product_id)
            .execute(pool)
            .await
            .expect("set stock");
    }

    async fn count(pool: &SqlitePool, sql: &str) -> i64 {
        sqlx::query_scalar(sqlx::AssertSqlSafe(sql))
            .fetch_one(pool)
            .await
            .expect("count")
    }

    pub(crate) fn order_request(phone: &str, machine: i32) -> CreateOrderRequest {
        CreateOrderRequest {
            customer: CheckoutCustomerInput {
                first_name: "Maria".to_string(),
                last_name: "Santos".to_string(),
                middle_name: None,
                phone_number: phone.to_string(),
                email: Some("maria@example.com".to_string()),
                address: None,
            },
            service_id: FULL_SERVICE_ID,
            weight_grams: 5_500,
            garment_type: None,
            washing_machine_no: machine,
            rush: false,
            delivery_type: DeliveryType::Pickup,
            payment_type: PaymentType::Cash,
            use_loyalty_points: false,
            addons: vec![],
            reference_number: None,
            receipt_email: None,
        }
    }

    fn service(price: i32) -> ServiceRow {
        ServiceRow {
            id: FULL_SERVICE_ID,
            code: "FULL_SERVICE".to_string(),
            display_name: "Full Service".to_string(),
            description: None,
            unit_price_centavos: price,
            is_active: true,
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    fn addon(id: i64, qty: i64, price: i64) -> PricedAddon {
        PricedAddon {
            product_id: id,
            name: format!("Addon {id}"),
            quantity: qty,
            unit_price_centavos: price,
            cost_centavos: 0,
            track_stock: true,
        }
    }

    #[test]
    fn quote_sums_service_addons_and_rush_exactly() {
        let q = compute_quote(
            &service(17_500),
            &[addon(1, 2, 1_500), addon(5, 1, 2_000)],
            true,
            0,
            false,
            false,
        )
        .expect("quote");
        assert_eq!(q.addons_total_centavos, 5_000);
        assert_eq!(q.rush_fee_centavos, 5_000);
        assert_eq!(q.subtotal_centavos, 27_500);
        assert_eq!(q.discount_centavos, 0);
        assert_eq!(q.total_centavos, 27_500);
        assert_eq!(q.loyalty_points_earned, 1);
    }

    #[test]
    fn quote_loyalty_redeems_whole_points_capped_by_subtotal() {
        // Balance below subtotal: all 30 points used.
        let partial = compute_quote(&service(17_500), &[], false, 30, true, false).expect("q");
        assert_eq!(partial.loyalty_points_used, 30);
        assert_eq!(partial.discount_centavos, 3_000);
        assert_eq!(partial.total_centavos, 14_500);

        // Non-whole-peso subtotal: only whole points redeemed, centavo remainder stays payable.
        let capped = compute_quote(&service(17_550), &[], false, 500, true, false).expect("q");
        assert_eq!(capped.loyalty_points_used, 175);
        assert_eq!(capped.discount_centavos, 17_500);
        assert_eq!(capped.total_centavos, 50);

        // Flag off: balance ignored.
        let off = compute_quote(&service(17_500), &[], false, 500, false, false).expect("q");
        assert_eq!(off.loyalty_points_used, 0);
        assert_eq!(off.total_centavos, 17_500);
    }

    #[test]
    fn quote_earns_no_point_for_free_order_or_same_service_today() {
        let free = compute_quote(&service(17_500), &[], false, 1_000, true, false).expect("q");
        assert_eq!(free.total_centavos, 0);
        assert_eq!(free.loyalty_points_earned, 0);

        let repeat = compute_quote(&service(17_500), &[], false, 0, false, true).expect("q");
        assert_eq!(repeat.loyalty_points_earned, 0);
    }

    #[tokio::test]
    async fn create_order_commits_all_tables_for_new_customer() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;
        set_stock(&pool, LIQUID_DETERGENT_ID, 10).await;

        let mut req = order_request("0917-123-4567", 1);
        req.rush = true;
        req.addons = vec![
            OrderAddonInput {
                product_id: LIQUID_DETERGENT_ID,
                quantity: 2,
            },
            OrderAddonInput {
                product_id: EXTRA_WASH_DRY_ID,
                quantity: 1,
            },
        ];
        let created = create_order(&pool, &actor, req)
            .await
            .expect("create order");

        assert!(created.customer_created);
        assert_eq!(created.quote.total_centavos, 27_500);
        assert_eq!(created.new_loyalty_balance, 1);
        assert_eq!(created.status, OrderStatus::Received);

        let oid = created.order_id;
        assert_eq!(
            count(&pool, "SELECT quantity FROM products WHERE id = 1").await,
            8
        );
        assert_eq!(
            count(&pool, &format!("SELECT COUNT(*) FROM inventory_movements WHERE order_id = {oid} AND movement_type = 'SALE_DEDUCTION'")).await,
            1,
            "non-stocked addon must not create a movement"
        );
        assert_eq!(
            count(
                &pool,
                &format!("SELECT COUNT(*) FROM order_addons WHERE order_id = {oid}")
            )
            .await,
            2
        );
        assert_eq!(
            count(
                &pool,
                &format!("SELECT amount_centavos FROM transactions WHERE order_id = {oid}")
            )
            .await,
            27_500
        );
        assert_eq!(count(&pool, &format!("SELECT COUNT(*) FROM order_tracking WHERE order_id = {oid} AND status = 'RECEIVED' AND machine_no = 1")).await, 1);
        assert_eq!(
            count(
                &pool,
                &format!("SELECT COUNT(*) FROM order_tracking_history WHERE order_id = {oid}")
            )
            .await,
            1
        );
        assert_eq!(
            count(
                &pool,
                &format!("SELECT points_earned FROM loyalty_ledger WHERE order_id = {oid}")
            )
            .await,
            1
        );
        assert_eq!(
            count(
                &pool,
                "SELECT COUNT(*) FROM audit_logs WHERE action = 'ORDER_CREATED'"
            )
            .await,
            1
        );
    }

    #[tokio::test]
    async fn create_order_rolls_back_everything_on_insufficient_stock() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;
        set_stock(&pool, LIQUID_DETERGENT_ID, 5).await;
        set_stock(&pool, BLEACH_ID, 1).await;

        let mut req = order_request("09170000001", 1);
        // First line deducts successfully, second line fails mid-transaction.
        req.addons = vec![
            OrderAddonInput {
                product_id: LIQUID_DETERGENT_ID,
                quantity: 2,
            },
            OrderAddonInput {
                product_id: BLEACH_ID,
                quantity: 3,
            },
        ];
        let err = create_order(&pool, &actor, req)
            .await
            .expect_err("must fail");
        assert!(matches!(err, AppError::Conflict { .. }));

        assert_eq!(
            count(&pool, "SELECT quantity FROM products WHERE id = 1").await,
            5
        );
        assert_eq!(
            count(&pool, "SELECT quantity FROM products WHERE id = 6").await,
            1
        );
        assert_eq!(count(&pool, "SELECT COUNT(*) FROM orders").await, 0);
        assert_eq!(count(&pool, "SELECT COUNT(*) FROM order_addons").await, 0);
        assert_eq!(
            count(&pool, "SELECT COUNT(*) FROM inventory_movements").await,
            0
        );
        assert_eq!(count(&pool, "SELECT COUNT(*) FROM transactions").await, 0);
        assert_eq!(count(&pool, "SELECT COUNT(*) FROM order_tracking").await, 0);
        assert_eq!(
            count(&pool, "SELECT COUNT(*) FROM customers").await,
            0,
            "new customer rolled back"
        );
    }

    #[tokio::test]
    async fn create_order_redeems_loyalty_and_records_single_ledger_row() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;
        let first = create_order(&pool, &actor, order_request("09171112222", 1))
            .await
            .expect("first order");
        sqlx::query("UPDATE customers SET loyalty_points = 50 WHERE id = ?1")
            .bind(first.customer_id)
            .execute(&pool)
            .await
            .expect("seed points");
        // Free machine 1 is irrelevant; use machine 2. Different service so earning applies.
        let mut req = order_request("09171112222", 2);
        req.service_id = 1; // WASH_ONLY 7000
        req.use_loyalty_points = true;
        let second = create_order(&pool, &actor, req)
            .await
            .expect("second order");

        assert!(!second.customer_created);
        assert_eq!(second.quote.loyalty_points_used, 50);
        assert_eq!(second.quote.discount_centavos, 5_000);
        assert_eq!(second.quote.total_centavos, 2_000);
        assert_eq!(second.quote.loyalty_points_earned, 1);
        assert_eq!(second.new_loyalty_balance, 1);
        let oid = second.order_id;
        assert_eq!(
            count(&pool, &format!("SELECT COUNT(*) FROM loyalty_ledger WHERE order_id = {oid} AND points_used = 50 AND points_earned = 1")).await,
            1
        );
        assert_eq!(
            count(&pool, &format!("SELECT COUNT(*) FROM orders WHERE id = {oid} AND discount_type = 'LOYALTY_POINTS'")).await,
            1
        );
    }

    #[tokio::test]
    async fn same_service_same_day_does_not_earn_again() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;
        create_order(&pool, &actor, order_request("09173334444", 1))
            .await
            .expect("first");
        let second = create_order(&pool, &actor, order_request("09173334444", 2))
            .await
            .expect("second");
        assert_eq!(second.quote.loyalty_points_earned, 0);
        assert_eq!(second.new_loyalty_balance, 1);
    }

    #[tokio::test]
    async fn occupied_machine_is_rejected() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;
        create_order(&pool, &actor, order_request("09175550001", 3))
            .await
            .expect("first");
        let err = create_order(&pool, &actor, order_request("09175550002", 3))
            .await
            .expect_err("machine busy");
        assert!(matches!(err, AppError::Conflict { .. }));

        let catalog = get_cashier_catalog(&pool).await.expect("catalog");
        assert_eq!(catalog.occupied_machines, vec![3]);
    }

    #[tokio::test]
    async fn create_order_validation_boundaries() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;

        type OrderMutator = Box<dyn Fn(&mut CreateOrderRequest)>;
        let cases: Vec<(&str, OrderMutator)> = vec![
            ("weight_grams", Box::new(|r| r.weight_grams = 0)),
            (
                "weight_grams",
                Box::new(|r| r.weight_grams = MAX_WEIGHT_GRAMS + 1),
            ),
            ("weight_grams", Box::new(|r| r.weight_grams = -500)),
            ("washing_machine_no", Box::new(|r| r.washing_machine_no = 4)),
            ("washing_machine_no", Box::new(|r| r.washing_machine_no = 0)),
            (
                "phone_number",
                Box::new(|r| r.customer.phone_number = "12".to_string()),
            ),
            (
                "email",
                Box::new(|r| r.customer.email = Some("bad-email".to_string())),
            ),
            (
                "reference_number",
                Box::new(|r| {
                    r.payment_type = PaymentType::Gcash;
                    r.reference_number = Some("123456789012".to_string());
                }),
            ),
            (
                "reference_number",
                Box::new(|r| {
                    r.payment_type = PaymentType::Gcash;
                    r.reference_number = Some("12345678901a3".to_string());
                }),
            ),
            (
                "addons",
                Box::new(|r| {
                    r.addons = vec![OrderAddonInput {
                        product_id: 1,
                        quantity: 0,
                    }]
                }),
            ),
            (
                "addons",
                Box::new(|r| {
                    r.addons = vec![OrderAddonInput {
                        product_id: 1,
                        quantity: -1,
                    }]
                }),
            ),
            (
                "addons",
                Box::new(|r| {
                    r.addons = vec![OrderAddonInput {
                        product_id: 1,
                        quantity: MAX_ADDON_QTY + 1,
                    }]
                }),
            ),
            (
                "addons",
                Box::new(|r| {
                    r.addons = vec![
                        OrderAddonInput {
                            product_id: 5,
                            quantity: 1,
                        },
                        OrderAddonInput {
                            product_id: 5,
                            quantity: 1,
                        },
                    ]
                }),
            ),
            (
                "first_name",
                Box::new(|r| r.customer.first_name = "  ".to_string()),
            ),
        ];

        for (expected_field, mutate) in cases {
            let mut req = order_request("09179990000", 1);
            mutate(&mut req);
            match create_order(&pool, &actor, req).await {
                Err(AppError::Validation { field, .. }) => assert_eq!(field, expected_field),
                other => panic!("expected validation on {expected_field}, got {other:?}"),
            }
        }
        assert_eq!(count(&pool, "SELECT COUNT(*) FROM orders").await, 0);
    }

    #[tokio::test]
    async fn inactive_service_and_inactive_customer_are_rejected() {
        let pool = init_in_memory_pool().await.expect("pool");
        let actor = seed_admin(&pool).await;
        sqlx::query("UPDATE services SET is_active = 0 WHERE id = 2")
            .execute(&pool)
            .await
            .expect("deactivate");
        let mut req = order_request("09176660000", 1);
        req.service_id = 2;
        assert!(matches!(
            create_order(&pool, &actor, req).await,
            Err(AppError::Validation { .. })
        ));

        let first = create_order(&pool, &actor, order_request("09176660000", 1))
            .await
            .expect("create");
        sqlx::query("UPDATE customers SET status = 'INACTIVE' WHERE id = ?1")
            .bind(first.customer_id)
            .execute(&pool)
            .await
            .expect("inactive");
        assert!(matches!(
            create_order(&pool, &actor, order_request("09176660000", 2)).await,
            Err(AppError::Conflict { .. })
        ));
    }

    #[tokio::test]
    async fn quote_rejects_addon_exceeding_stock() {
        let pool = init_in_memory_pool().await.expect("pool");
        set_stock(&pool, BLEACH_ID, 1).await;
        let err = calculate_order_quote(
            &pool,
            OrderQuoteRequest {
                customer_id: None,
                service_id: FULL_SERVICE_ID,
                rush: false,
                use_loyalty_points: false,
                addons: vec![OrderAddonInput {
                    product_id: BLEACH_ID,
                    quantity: 2,
                }],
            },
        )
        .await
        .expect_err("stock check");
        assert!(matches!(err, AppError::Validation { .. }));
    }

    #[tokio::test]
    async fn rbac_cashier_can_create_orders_but_not_delete() {
        let pool = init_in_memory_pool().await.expect("pool");
        let state = AppState::new(
            pool,
            AppConfig {
                db_path: PathBuf::from(":memory:"),
                app_version: "0.1.0".to_string(),
            },
        );
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::Cashier,
                PermissionAction::Edit
            )
            .await,
            Err(AppError::Unauthorized)
        ));
        *state.session.write().await = Some(Session {
            user_id: 2,
            email: "cashier@daintysuds.local".to_string(),
            display_name: "Test Cashier".to_string(),
            role: Role::Cashier,
            issued_at: "2026-12-27T00:00:00.000Z".to_string(),
        });
        assert!(auth_service::require_module_action(
            &state,
            PermissionModule::Cashier,
            PermissionAction::Edit
        )
        .await
        .is_ok());
        assert!(matches!(
            auth_service::require_module_action(
                &state,
                PermissionModule::Cashier,
                PermissionAction::Delete
            )
            .await,
            Err(AppError::Forbidden)
        ));
    }
}
