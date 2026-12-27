//! HTML receipt renderer with strict escaping and safe local export.
//! Prevents XSS / template injection from customer names, addresses, or remarks.

use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct ReceiptAddonLine {
    pub name: String,
    pub quantity: i32,
    pub unit_price_centavos: i64,
    pub line_total_centavos: i64,
}

#[derive(Debug, Clone)]
pub struct ReceiptData {
    pub order_id: i64,
    pub order_date: String,
    pub customer_name: String,
    pub customer_email: Option<String>,
    pub customer_phone: String,
    pub customer_address: Option<String>,
    pub service_name: String,
    pub service_price_centavos: i64,
    pub weight_kg: Option<String>,
    pub garment_type: String,
    pub rush_fee_centavos: i64,
    pub addons: Vec<ReceiptAddonLine>,
    pub subtotal_centavos: i64,
    pub discount_centavos: i64,
    pub total_centavos: i64,
    pub payment_method: String,
    pub washing_machine: i32,
    pub delivery_type: String,
    pub loyalty_points_used: i32,
    pub loyalty_points_earned: i32,
}

/// Escapes HTML special characters for safe interpolation.
pub fn escape_html(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(ch),
        }
    }
    out
}

/// Formats integer centavos as Philippine peso string (e.g., `17500` -> `PHP 175.00`).
pub fn format_centavos(centavos: i64) -> String {
    let sign = if centavos < 0 { "-" } else { "" };
    let abs = centavos.unsigned_abs();
    let pesos = abs / 100;
    let cents = abs % 100;
    format!("{sign}PHP {pesos}.{cents:02}")
}

/// Renders a standalone printable/emailable HTML receipt with strict HTML escaping.
pub fn render_receipt_html(data: &ReceiptData) -> String {
    let mut service_rows = format!(
        r#"<div class="item-row"><span class="item-name">{}</span><span class="dotted-line"></span><span class="item-price">{}</span></div>"#,
        escape_html(&data.service_name),
        format_centavos(data.service_price_centavos)
    );
    if let Some(weight) = data.weight_kg.as_deref() {
        service_rows.push_str(&format!(
            r#"<div class="item-details">Garment: {} | Weight: {} kg</div>"#,
            escape_html(&data.garment_type),
            escape_html(weight)
        ));
    } else {
        service_rows.push_str(&format!(
            r#"<div class="item-details">Garment: {}</div>"#,
            escape_html(&data.garment_type)
        ));
    }

    if data.rush_fee_centavos > 0 {
        service_rows.push_str(&format!(
            r#"<div class="item-row"><span class="item-name">Rush Fee</span><span class="dotted-line"></span><span class="item-price">{}</span></div>"#,
            format_centavos(data.rush_fee_centavos)
        ));
    }

    let addon_section = if data.addons.is_empty() {
        String::new()
    } else {
        let mut s = String::from(r#"<div class="section-title">Add-ons</div>"#);
        for addon in &data.addons {
            s.push_str(&format!(
                r#"<div class="item-row"><span class="item-name">{} &times; {}</span><span class="dotted-line"></span><span class="item-price">{}</span></div>"#,
                escape_html(&addon.name),
                addon.quantity,
                format_centavos(addon.line_total_centavos)
            ));
        }
        s
    };

    let email_text = data
        .customer_email
        .as_deref()
        .map(escape_html)
        .unwrap_or_else(|| "—".to_string());
    let address_text = data
        .customer_address
        .as_deref()
        .map(escape_html)
        .unwrap_or_else(|| "—".to_string());

    let discount_line = if data.discount_centavos > 0 {
        format!(
            r#"<p>Loyalty Discount: <strong>-{}</strong></p>"#,
            format_centavos(data.discount_centavos)
        )
    } else {
        String::new()
    };

    format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dainty Suds Receipt #{order_id}</title>
<style>
  body {{ font-family: Arial, Helvetica, sans-serif; background: #fafafa; margin: 0; padding: 16px; color: #222; }}
  .container {{ max-width: 600px; margin: 0 auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 28px; }}
  h1 {{ font-size: 24px; text-align: center; margin: 0 0 6px; }}
  .subtitle {{ text-align: center; margin: 0 0 18px; color: #666; font-size: 13px; }}
  hr {{ border: none; border-top: 1px solid #e5e7eb; margin: 18px 0; }}
  .section-title {{ font-size: 15px; font-weight: bold; margin: 14px 0 8px; }}
  .item-row {{ display: flex; justify-content: space-between; margin: 6px 0; font-size: 14px; }}
  .item-name {{ font-weight: 600; }}
  .item-details {{ font-size: 12px; color: #666; margin-bottom: 6px; }}
  .dotted-line {{ flex-grow: 1; border-bottom: 1px dotted #ccc; margin: 0 8px; align-self: flex-end; }}
  .item-price {{ font-weight: 600; white-space: nowrap; }}
  .totals {{ text-align: right; font-size: 14px; }}
  .totals .total-amount {{ font-size: 18px; color: #3730a3; margin-top: 8px; }}
  .info-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 14px; font-size: 13px; }}
  .info-section {{ background: #f9fafb; padding: 12px; border-radius: 6px; }}
  .info-section h3 {{ margin: 0 0 8px; font-size: 14px; }}
  .info-section p {{ margin: 4px 0; }}
  .footer {{ text-align: center; font-size: 12px; color: #666; margin-top: 20px; border-top: 1px solid #e5e7eb; padding-top: 14px; }}
  @media print {{ body {{ background: #fff; padding: 0; }} .container {{ border: none; padding: 0; }} }}
</style>
</head>
<body>
<div class="container">
  <h1>Thanks for choosing Dainty Suds!</h1>
  <p class="subtitle">Official Laundry Service Receipt</p>
  <hr>
  <div class="section-title">Service Availed</div>
  {service_rows}
  {addon_section}
  <hr>
  <div class="totals">
    <p>Subtotal: <strong>{subtotal}</strong></p>
    {discount_line}
    <p class="total-amount">Total: <strong>{total}</strong></p>
  </div>
  <hr>
  <div class="info-grid">
    <div class="info-section">
      <h3>Customer</h3>
      <p><strong>Name:</strong> {customer_name}</p>
      <p><strong>Phone:</strong> {customer_phone}</p>
      <p><strong>Email:</strong> {email_text}</p>
      <p><strong>Address:</strong> {address_text}</p>
    </div>
    <div class="info-section">
      <h3>Order Details</h3>
      <p><strong>Order #:</strong> #{order_id}</p>
      <p><strong>Date:</strong> {order_date}</p>
      <p><strong>Payment:</strong> {payment_method}</p>
      <p><strong>Machine #:</strong> {washing_machine}</p>
      <p><strong>Delivery:</strong> {delivery_type}</p>
      <p><strong>Points Used:</strong> {points_used}</p>
      <p><strong>Points Earned:</strong> {points_earned}</p>
    </div>
  </div>
  <div class="footer">
    <p><strong>Dainty Suds Laundry Shop</strong></p>
    <p>15 Mercedes Avenue, San Miguel, Pasig City (In front of Shell Mercedes)</p>
    <p>09696486458 Smart</p>
  </div>
</div>
</body>
</html>"#,
        order_id = data.order_id,
        service_rows = service_rows,
        addon_section = addon_section,
        subtotal = format_centavos(data.subtotal_centavos),
        discount_line = discount_line,
        total = format_centavos(data.total_centavos),
        customer_name = escape_html(&data.customer_name),
        customer_phone = escape_html(&data.customer_phone),
        email_text = email_text,
        address_text = address_text,
        order_date = escape_html(&data.order_date),
        payment_method = escape_html(&data.payment_method),
        washing_machine = data.washing_machine,
        delivery_type = escape_html(&data.delivery_type),
        points_used = data.loyalty_points_used,
        points_earned = data.loyalty_points_earned,
    )
}

/// Saves a rendered receipt HTML file into `receipts_dir/receipt-<order_id>.html`.
pub fn save_receipt_html(
    receipts_dir: &Path,
    order_id: i64,
    html: &str,
) -> Result<PathBuf, String> {
    if order_id <= 0 {
        return Err("Order ID must be positive.".to_string());
    }
    std::fs::create_dir_all(receipts_dir)
        .map_err(|e| format!("Failed to create receipts directory: {e}"))?;
    let target = receipts_dir.join(format!("receipt-{order_id}.html"));
    std::fs::write(&target, html.as_bytes())
        .map_err(|e| format!("Failed to write receipt file: {e}"))?;
    Ok(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escapes_xss_payloads_in_receipt() {
        let html = render_receipt_html(&ReceiptData {
            order_id: 42,
            order_date: "2026-12-27".into(),
            customer_name: r#"<script>alert("xss")</script>"#.into(),
            customer_email: Some("a&b@example.com".into()),
            customer_phone: "09171234567".into(),
            customer_address: Some("<b>Main St</b>".into()),
            service_name: "Full Service".into(),
            service_price_centavos: 17500,
            weight_kg: Some("5.0".into()),
            garment_type: "MIXED".into(),
            rush_fee_centavos: 5000,
            addons: vec![ReceiptAddonLine {
                name: "Detergent & Softener".into(),
                quantity: 2,
                unit_price_centavos: 1500,
                line_total_centavos: 3000,
            }],
            subtotal_centavos: 25500,
            discount_centavos: 1000,
            total_centavos: 24500,
            payment_method: "CASH".into(),
            washing_machine: 1,
            delivery_type: "PICKUP".into(),
            loyalty_points_used: 10,
            loyalty_points_earned: 1,
        });

        assert!(!html.contains("<script>"));
        assert!(html.contains("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
        assert!(html.contains("a&amp;b@example.com"));
        assert!(html.contains("PHP 245.00"));
        assert!(html.contains("Rush Fee"));
        assert!(html.contains("Detergent &amp; Softener"));
    }
}
