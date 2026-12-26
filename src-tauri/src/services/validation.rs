use crate::error::AppError;

pub fn validate_required(field: &str, raw: &str, message: &str) -> Result<String, AppError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation {
            field: field.to_string(),
            message: message.to_string(),
        });
    }
    Ok(trimmed.to_string())
}

pub fn validate_non_negative(field: &str, value: i32, message: &str) -> Result<(), AppError> {
    if value < 0 {
        return Err(AppError::Validation {
            field: field.to_string(),
            message: message.to_string(),
        });
    }
    Ok(())
}

pub fn clean_optional(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
}

pub fn validate_email(raw: &str) -> Result<String, AppError> {
    let email = raw.trim().to_lowercase();
    if email.is_empty() || email.contains(char::is_whitespace) {
        return Err(invalid_email());
    }
    let Some((local, domain)) = email.split_once('@') else {
        return Err(invalid_email());
    };
    if local.is_empty() || !domain.contains('.') || domain.starts_with('.') || domain.ends_with('.')
    {
        return Err(invalid_email());
    }
    Ok(email)
}

pub fn validate_optional_email(raw: Option<&str>) -> Result<Option<String>, AppError> {
    let Some(cleaned) = clean_optional(raw) else {
        return Ok(None);
    };
    validate_email(&cleaned).map(Some)
}

/// Validates 7..=15 ASCII digits; when `normalize` is true returns digits with optional leading `+`.
pub fn validate_phone(raw: &str, normalize: bool) -> Result<String, AppError> {
    let trimmed = raw.trim();
    let has_plus = trimmed.starts_with('+');
    let digits: String = trimmed.chars().filter(char::is_ascii_digit).collect();
    if !(7..=15).contains(&digits.len()) {
        return Err(AppError::Validation {
            field: "phone_number".to_string(),
            message: "Phone number must contain 7 to 15 digits.".to_string(),
        });
    }
    if normalize {
        Ok(if has_plus {
            format!("+{digits}")
        } else {
            digits
        })
    } else {
        Ok(trimmed.to_string())
    }
}

pub fn validate_optional_phone(
    raw: Option<&str>,
    normalize: bool,
) -> Result<Option<String>, AppError> {
    let Some(cleaned) = clean_optional(raw) else {
        return Ok(None);
    };
    validate_phone(&cleaned, normalize).map(Some)
}

fn invalid_email() -> AppError {
    AppError::Validation {
        field: "email".to_string(),
        message: "Please enter a valid email address.".to_string(),
    }
}
