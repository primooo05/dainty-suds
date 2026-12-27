//! SMTP email adapter using `lettre` (`tokio1-rustls-tls`, zero hardcoded secrets).
//!
//! Configuration is read from environment variables:
//! - `SMTP_HOST` (e.g., `smtp.gmail.com`)
//! - `SMTP_PORT` (optional, default `587`)
//! - `SMTP_USERNAME`
//! - `SMTP_FROM` (optional, defaults to `SMTP_USERNAME`)
//!
//! Password is read from OS keyring (`smtp_password`) with `SMTP_PASSWORD` dev fallback.

use async_trait::async_trait;
use lettre::{
    message::{header::ContentType, Mailbox},
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};

use crate::infra::secrets::{read_secret, KEY_SMTP_PASSWORD};

pub const ENV_SMTP_HOST: &str = "SMTP_HOST";
pub const ENV_SMTP_PORT: &str = "SMTP_PORT";
pub const ENV_SMTP_USERNAME: &str = "SMTP_USERNAME";
pub const ENV_SMTP_FROM: &str = "SMTP_FROM";
pub const ENV_SMTP_PASSWORD: &str = "SMTP_PASSWORD";

#[derive(Debug, Clone)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub from_address: String,
    password: String,
}

impl SmtpConfig {
    pub fn from_env_and_keyring() -> Option<Result<Self, String>> {
        let host = std::env::var(ENV_SMTP_HOST)
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())?;

        let port = match std::env::var(ENV_SMTP_PORT) {
            Ok(raw) if !raw.trim().is_empty() => match raw.trim().parse::<u16>() {
                Ok(p) if p > 0 => p,
                _ => return Some(Err("SMTP_PORT must be a valid port number (1-65535).".into())),
            },
            _ => 587,
        };

        let username = match std::env::var(ENV_SMTP_USERNAME) {
            Ok(u) if !u.trim().is_empty() => u.trim().to_string(),
            _ => return Some(Err("SMTP_USERNAME is required when SMTP_HOST is set.".into())),
        };

        let from_address = std::env::var(ENV_SMTP_FROM)
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
            .unwrap_or_else(|| username.clone());

        let Some(password) = read_secret(KEY_SMTP_PASSWORD, ENV_SMTP_PASSWORD) else {
            return Some(Err(
                "SMTP password not found in OS keyring or SMTP_PASSWORD.".into(),
            ));
        };

        Some(Ok(Self {
            host,
            port,
            username,
            from_address,
            password,
        }))
    }
}

#[async_trait]
pub trait EmailGateway: Send + Sync {
    async fn send_html(&self, to: &str, subject: &str, html_body: &str) -> Result<(), String>;
}

pub struct SmtpEmailGateway {
    config: SmtpConfig,
}

impl SmtpEmailGateway {
    pub fn new(config: SmtpConfig) -> Self {
        Self { config }
    }
}

#[async_trait]
impl EmailGateway for SmtpEmailGateway {
    async fn send_html(&self, to: &str, subject: &str, html_body: &str) -> Result<(), String> {
        let from: Mailbox = self
            .config
            .from_address
            .parse()
            .map_err(|e| format!("Invalid sender email address: {e}"))?;
        let to_addr: Mailbox = to
            .trim()
            .parse()
            .map_err(|e| format!("Invalid recipient email address: {e}"))?;

        let email = Message::builder()
            .from(from)
            .to(to_addr)
            .subject(subject.trim())
            .header(ContentType::TEXT_HTML)
            .body(html_body.to_string())
            .map_err(|e| format!("Failed to construct email message: {e}"))?;

        let creds = Credentials::new(self.config.username.clone(), self.config.password.clone());

        let mailer = AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&self.config.host)
            .map_err(|e| format!("Invalid SMTP relay configuration: {e}"))?
            .port(self.config.port)
            .credentials(creds)
            .build();

        mailer
            .send(email)
            .await
            .map_err(|e| format!("SMTP send failed: {e}"))?;

        tracing::info!("Receipt email dispatched via SMTP");
        Ok(())
    }
}
