pub mod commands;
pub mod db;
pub mod error;
pub mod infra;
pub mod models;
pub mod repositories;
pub mod services;
pub mod state;

use std::path::PathBuf;

use specta_typescript::Typescript;
use tauri::Manager;
use tauri_specta::{collect_commands, Builder, ErrorHandlingMode};
use tracing_subscriber::{fmt, EnvFilter};

use crate::state::{AppConfig, AppState};

pub fn build_specta_builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .commands(collect_commands![
            commands::health::ping_db,
            commands::auth::login,
            commands::auth::logout,
            commands::auth::get_current_session,
            commands::settings::list_users,
            commands::settings::create_user,
            commands::settings::update_user,
            commands::settings::change_password,
            commands::settings::set_user_active,
            commands::inventory::list_categories,
            commands::inventory::create_category,
            commands::inventory::update_category,
            commands::inventory::list_suppliers,
            commands::inventory::create_supplier,
            commands::inventory::update_supplier,
            commands::inventory::list_services,
            commands::inventory::update_service,
            commands::inventory::list_products,
            commands::inventory::list_low_stock_products,
            commands::inventory::get_inventory_summary,
            commands::inventory::create_product,
            commands::inventory::update_product,
            commands::inventory::adjust_stock,
            commands::inventory::discontinue_product,
            commands::inventory::restore_product,
            commands::inventory::list_inventory_movements,
            commands::customers::list_customers,
            commands::customers::get_customer_summary,
            commands::customers::create_customer,
            commands::customers::update_customer,
            commands::customers::set_customer_status,
            commands::customers::adjust_loyalty_points,
            commands::customers::list_loyalty_ledger,
            commands::cashier::get_cashier_catalog,
            commands::cashier::find_customer_by_phone,
            commands::cashier::calculate_order_quote,
            commands::cashier::create_order,
            commands::tracking::list_tracked_orders,
            commands::tracking::get_tracking_history,
            commands::tracking::update_order_status,
            commands::dashboard::get_dashboard_summary,
            commands::dashboard::get_dashboard_forecast,
            commands::history::get_history_summary,
            commands::history::list_transactions,
            commands::history::get_transaction_stats,
            commands::history::list_audit_logs,
            commands::history::list_sms_logs,
            commands::history::get_sms_stats,
            commands::integrations::get_backup_settings,
            commands::integrations::update_backup_settings,
            commands::integrations::run_backup_now,
            commands::integrations::list_backup_history,
            commands::integrations::check_sms_gateway,
            commands::integrations::send_sms,
            commands::integrations::export_order_receipt,
            commands::integrations::email_order_receipt,
        ])
        .error_handling(ErrorHandlingMode::Result)
}

fn init_tracing() {
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new("info,dainty_suds_tauri_lib=debug,sqlx=warn"));

    let _ = fmt().with_env_filter(filter).with_target(true).try_init();
}

fn resolve_db_path(app: &tauri::App) -> Result<PathBuf, Box<dyn std::error::Error>> {
    if let Ok(override_path) = std::env::var("DAINTY_SUDS_DB_PATH") {
        let trimmed = override_path.trim();
        if !trimmed.is_empty() {
            return Ok(PathBuf::from(trimmed));
        }
    }

    let app_data_dir = app.path().app_data_dir()?;
    Ok(app_data_dir.join("dainty_suds.db"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(debug_assertions)]
    {
        dotenvy::dotenv().ok();
    }

    init_tracing();

    let builder = build_specta_builder();

    #[cfg(debug_assertions)]
    builder
        .export(Typescript::default(), "../frontend/bindings.ts")
        .expect("failed to export TypeScript bindings");

    let invoke_handler = builder.invoke_handler();

    tauri::Builder::default()
        .invoke_handler(invoke_handler)
        .setup(move |app| {
            builder.mount_events(app)?;

            let db_path = resolve_db_path(app)?;
            let pool = tauri::async_runtime::block_on(db::init_pool(&db_path))
                .map_err(|err| format!("database initialization failed: {err}"))?;

            let config = AppConfig {
                db_path,
                app_version: app.package_info().version.to_string(),
            };

            app.manage(AppState::new(pool, config));
            tracing::info!("Dainty Suds backend initialized");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Dainty Suds application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn export_typescript_bindings() {
        let output_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/bindings.ts");
        build_specta_builder()
            .export(Typescript::default(), &output_path)
            .expect("failed to export TypeScript bindings");
        assert!(output_path.exists());
    }
}
