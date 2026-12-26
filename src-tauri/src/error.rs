use serde::Serialize;
use specta::Type;
use thiserror::Error;

/// Serializable error contract returned to the frontend over IPC.
/// Never contains raw SQL, stack traces, credentials, or internal file paths.
#[derive(Debug, Clone, Serialize, Type)]
pub struct ErrorDto {
    pub code: String,
    pub message: String,
    pub field: Option<String>,
}

/// Unified domain/IPC error hierarchy.
#[derive(Debug, Error)]
pub enum AppError {
    #[error("Authentication required")]
    Unauthorized,

    #[error("Insufficient permissions")]
    Forbidden,

    #[error("{message}")]
    Validation { field: String, message: String },

    #[error("{entity} not found")]
    NotFound { entity: String },

    #[error("{message}")]
    Conflict { message: String },

    #[error("External service '{service}' failed")]
    ExternalService { service: String, message: String },

    #[error("Database operation failed")]
    Database(#[source] sqlx::Error),

    #[error("Internal application error")]
    Internal(String),
}

impl AppError {
    pub fn to_dto(&self) -> ErrorDto {
        match self {
            Self::Unauthorized => ErrorDto {
                code: "UNAUTHORIZED".to_string(),
                message: "Authentication required.".to_string(),
                field: None,
            },
            Self::Forbidden => ErrorDto {
                code: "FORBIDDEN".to_string(),
                message: "You do not have permission to perform this action.".to_string(),
                field: None,
            },
            Self::Validation { field, message } => ErrorDto {
                code: "VALIDATION".to_string(),
                message: message.clone(),
                field: Some(field.clone()),
            },
            Self::NotFound { entity } => ErrorDto {
                code: "NOT_FOUND".to_string(),
                message: format!("{entity} not found."),
                field: None,
            },
            Self::Conflict { message } => ErrorDto {
                code: "CONFLICT".to_string(),
                message: message.clone(),
                field: None,
            },
            Self::ExternalService { service, message } => {
                tracing::error!(service = %service, detail = %message, "External service error");
                ErrorDto {
                    code: "EXTERNAL_SERVICE".to_string(),
                    message: format!("Unable to reach {service}. Please try again."),
                    field: None,
                }
            }
            Self::Database(err) => {
                tracing::error!(error = %err, "Database error");
                ErrorDto {
                    code: "DATABASE".to_string(),
                    message: "A database error occurred.".to_string(),
                    field: None,
                }
            }
            Self::Internal(detail) => {
                tracing::error!(detail = %detail, "Internal error");
                ErrorDto {
                    code: "INTERNAL".to_string(),
                    message: "An unexpected internal error occurred.".to_string(),
                    field: None,
                }
            }
        }
    }
}

impl From<sqlx::Error> for AppError {
    fn from(value: sqlx::Error) -> Self {
        Self::Database(value)
    }
}

impl From<AppError> for ErrorDto {
    fn from(value: AppError) -> Self {
        value.to_dto()
    }
}
