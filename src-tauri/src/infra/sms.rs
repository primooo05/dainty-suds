//! Termux HTTP SMS gateway adapter.
//!
//! Reference protocol (`DesktopDaintySuds-ref`):
//! - `GET  {base_url}/status`   -> expects HTTP 200
//! - `POST {base_url}/send-sms` -> JSON `{ "phone": "09XXXXXXXXX", "message": "..." }`
//!   and expects JSON `{ "status": "success" }` (or `{ "status": "error", "message": "..." }`).
//!
//! Security hardening over the reference project:
//! - Optional/recommended shared token sent in `X-API-Token` header (from OS keyring or env).
//! - Short connect/request timeouts so the desktop UI never hangs when the phone is offline.
//! - Strict Philippine mobile validation (`09XXXXXXXXX`) before calling the network.
//! - Never logs tokens or full phone numbers in plaintext.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use async_trait::async_trait;
use serde::{Deserialize, Serialize};

use crate::infra::secrets::{read_secret, KEY_TERMUX_TOKEN};

pub const ENV_TERMUX_URL: &str = "TERMUX_SERVER_URL";
pub const ENV_TERMUX_TOKEN: &str = "TERMUX_API_TOKEN";
pub const HEADER_API_TOKEN: &str = "X-API-Token";

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const HEALTH_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug, Clone)]
pub struct SmsDeliveryResult {
    pub reference_id: String,
    pub provider: String,
}

#[async_trait]
pub trait SmsGateway: Send + Sync {
    async fn health_check(&self) -> Result<(), String>;
    async fn send(&self, phone: &str, message: &str) -> Result<SmsDeliveryResult, String>;
}

#[derive(Debug, Clone)]
pub struct TermuxSmsGateway {
    base_url: String,
    api_token: Option<String>,
    client: reqwest::Client,
}

#[derive(Debug, Serialize)]
struct TermuxSendPayload<'a> {
    phone: &'a str,
    message: &'a str,
}

#[derive(Debug, Deserialize)]
struct TermuxSendResponse {
    status: String,
    #[serde(default)]
    message: Option<String>,
}

impl TermuxSmsGateway {
    pub fn new(base_url: String, api_token: Option<String>) -> Result<Self, String> {
        let cleaned = base_url.trim().trim_end_matches('/').to_string();
        if cleaned.is_empty() {
            return Err("TERMUX_SERVER_URL is empty.".to_string());
        }
        if !cleaned.starts_with("http://") && !cleaned.starts_with("https://") {
            return Err("TERMUX_SERVER_URL must start with http:// or https://.".to_string());
        }

        let client = reqwest::Client::builder()
            .connect_timeout(HEALTH_TIMEOUT)
            .timeout(REQUEST_TIMEOUT)
            .build()
            .map_err(|e| format!("Failed to initialize SMS HTTP client: {e}"))?;

        Ok(Self {
            base_url: cleaned,
            api_token: api_token
                .map(|t| t.trim().to_string())
                .filter(|t| !t.is_empty()),
            client,
        })
    }

    /// Builds a gateway from `TERMUX_SERVER_URL` and OS keyring (`termux_api_token`) / `TERMUX_API_TOKEN`.
    /// Returns `None` when no server URL is configured (gracefully disabled).
    pub fn from_env_and_keyring() -> Option<Result<Self, String>> {
        let url = std::env::var(ENV_TERMUX_URL)
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())?;
        let token = read_secret(KEY_TERMUX_TOKEN, ENV_TERMUX_TOKEN);
        Some(Self::new(url, token))
    }

    pub fn base_url(&self) -> &str {
        &self.base_url
    }
}

/// Validates and normalizes Philippine mobile numbers to `09XXXXXXXXX` (11 digits).
pub fn normalize_ph_mobile(raw: &str) -> Result<String, String> {
    let cleaned: String = raw
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-')
        .collect();

    let local = if let Some(rest) = cleaned.strip_prefix("+63") {
        format!("0{rest}")
    } else if let Some(rest) = cleaned.strip_prefix("63") {
        if rest.len() == 10 && rest.starts_with('9') {
            format!("0{rest}")
        } else {
            cleaned
        }
    } else {
        cleaned
    };

    if local.len() == 11
        && local.starts_with("09")
        && local.chars().all(|c| c.is_ascii_digit())
    {
        Ok(local)
    } else {
        Err("Invalid Philippine mobile number format (expected 09XXXXXXXXX).".to_string())
    }
}

/// Masks a phone number for safe structured logging (e.g., `0917***5678`).
pub fn mask_phone(phone: &str) -> String {
    let digits: Vec<char> = phone.chars().collect();
    if digits.len() <= 4 {
        return "****".to_string();
    }
    let head: String = digits.iter().take(4).collect();
    let tail: String = digits[digits.len().saturating_sub(4)..].iter().collect();
    format!("{head}***{tail}")
}

fn make_reference_id() -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis();
    format!("TRX-{millis}")
}

#[async_trait]
impl SmsGateway for TermuxSmsGateway {
    async fn health_check(&self) -> Result<(), String> {
        let mut req = self
            .client
            .get(format!("{}/status", self.base_url))
            .timeout(HEALTH_TIMEOUT);

        if let Some(token) = self.api_token.as_deref() {
            req = req.header(HEADER_API_TOKEN, token);
        }

        let res = req
            .send()
            .await
            .map_err(|e| format!("Cannot reach Termux SMS server: {e}"))?;

        if res.status().is_success() {
            Ok(())
        } else {
            Err(format!("Termux SMS server returned HTTP {}.", res.status()))
        }
    }

    async fn send(&self, phone: &str, message: &str) -> Result<SmsDeliveryResult, String> {
        let normalized_phone = normalize_ph_mobile(phone)?;
        let body_text = message.trim();
        if body_text.is_empty() {
            return Err("SMS message cannot be empty.".to_string());
        }

        let mut req = self
            .client
            .post(format!("{}/send-sms", self.base_url))
            .json(&TermuxSendPayload {
                phone: &normalized_phone,
                message: body_text,
            });

        if let Some(token) = self.api_token.as_deref() {
            req = req.header(HEADER_API_TOKEN, token);
        }

        let res = req
            .send()
            .await
            .map_err(|e| format!("Termux SMS request failed: {e}"))?;

        let status_code = res.status();
        let parsed: TermuxSendResponse = res
            .json()
            .await
            .map_err(|e| format!("Invalid Termux SMS response (HTTP {status_code}): {e}"))?;

        if status_code.is_success() && parsed.status.eq_ignore_ascii_case("success") {
            tracing::info!(
                recipient = %mask_phone(&normalized_phone),
                "SMS accepted by Termux gateway"
            );
            Ok(SmsDeliveryResult {
                reference_id: make_reference_id(),
                provider: "TERMUX".to_string(),
            })
        } else {
            let reason = parsed
                .message
                .filter(|m| !m.trim().is_empty())
                .unwrap_or_else(|| format!("HTTP {status_code}"));
            tracing::warn!(
                recipient = %mask_phone(&normalized_phone),
                reason = %reason,
                "Termux gateway rejected SMS"
            );
            Err(reason)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_valid_ph_numbers() {
        assert_eq!(normalize_ph_mobile("09171234567").unwrap(), "09171234567");
        assert_eq!(normalize_ph_mobile("0917 123-4567").unwrap(), "09171234567");
        assert_eq!(normalize_ph_mobile("+639171234567").unwrap(), "09171234567");
        assert_eq!(normalize_ph_mobile("639171234567").unwrap(), "09171234567");
    }

    #[test]
    fn rejects_invalid_ph_numbers() {
        assert!(normalize_ph_mobile("").is_err());
        assert!(normalize_ph_mobile("08171234567").is_err());
        assert!(normalize_ph_mobile("091712345").is_err());
        assert!(normalize_ph_mobile("0917123456789").is_err());
        assert!(normalize_ph_mobile("0917abc4567").is_err());
    }

    #[test]
    fn masks_phone_safely() {
        assert_eq!(mask_phone("09171234567"), "0917***4567");
        assert_eq!(mask_phone("1234"), "****");
    }

    #[test]
    fn rejects_invalid_gateway_url() {
        assert!(TermuxSmsGateway::new("".to_string(), None).is_err());
        assert!(TermuxSmsGateway::new("ftp://192.168.1.2:5000".to_string(), None).is_err());
        assert!(TermuxSmsGateway::new("http://192.168.1.2:5000/".to_string(), None)
            .unwrap()
            .base_url()
            .eq("http://192.168.1.2:5000"));
    }
}
