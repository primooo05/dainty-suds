//! OS credential store helper (Windows Credential Manager via `keyring`)
//! with dev-only environment variable fallback.
//! Never log or return secret values over IPC.

pub const SERVICE_NAME: &str = "com.daintysuds.pos";
pub const KEY_TERMUX_TOKEN: &str = "termux_api_token";
pub const KEY_SMTP_PASSWORD: &str = "smtp_password";

/// Reads a secret from OS keyring first, then falls back to the given env var.
pub fn read_secret(account: &str, env_var: &str) -> Option<String> {
    if let Ok(entry) = keyring::Entry::new(SERVICE_NAME, account) {
        if let Ok(value) = entry.get_password() {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }

    std::env::var(env_var)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

/// Persists a secret into the OS keyring.
pub fn store_secret(account: &str, value: &str) -> Result<(), String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Err("Secret value cannot be empty.".to_string());
    }
    let entry = keyring::Entry::new(SERVICE_NAME, account)
        .map_err(|e| format!("Failed to open keyring entry: {e}"))?;
    entry
        .set_password(trimmed)
        .map_err(|e| format!("Failed to save secret to keyring: {e}"))
}

/// Removes a secret from the OS keyring if present.
pub fn delete_secret(account: &str) -> Result<(), String> {
    let entry = keyring::Entry::new(SERVICE_NAME, account)
        .map_err(|e| format!("Failed to open keyring entry: {e}"))?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("Failed to remove secret from keyring: {e}")),
    }
}
