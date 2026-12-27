use sqlx::SqlitePool;

use crate::error::AppError;
use crate::infra::sms::{SmsGateway, TermuxSmsGateway};
use crate::models::integrations::{SendSmsResult, SmsGatewayStatus};
use crate::models::orders::OrderStatus;
use crate::repositories::sms_log_repo::{self, NewSmsLog};

const ALLOWED_SMS_TYPES: &[&str] = &[
    "READY_FOR_PICKUP",
    "OUT_FOR_DELIVERY",
    "CUSTOM_NOTIFICATION",
];

/// Formats the customer SMS message matching reference `OrderTrackingNotifier.java`.
pub fn format_status_sms(first_name: &str, status: OrderStatus) -> Option<(&'static str, String)> {
    let name = first_name.trim();
    let greeting = if name.is_empty() {
        "Hello".to_string()
    } else {
        format!("Hello {name}")
    };

    match status {
        OrderStatus::ReadyForPickup => Some((
            "READY_FOR_PICKUP",
            format!("{greeting}, your laundry is ready for pickup!"),
        )),
        OrderStatus::ReadyForDelivery => Some((
            "OUT_FOR_DELIVERY",
            format!("{greeting}, your laundry is out for delivery!"),
        )),
        _ => None,
    }
}

/// Checks whether the configured Termux SMS gateway is reachable.
pub async fn check_gateway_status() -> SmsGatewayStatus {
    let Some(gw_result) = TermuxSmsGateway::from_env_and_keyring() else {
        return SmsGatewayStatus {
            configured: false,
            reachable: false,
            message: "TERMUX_SERVER_URL is not configured.".to_string(),
        };
    };

    let gateway = match gw_result {
        Ok(gw) => gw,
        Err(err) => {
            return SmsGatewayStatus {
                configured: false,
                reachable: false,
                message: err,
            };
        }
    };

    match gateway.health_check().await {
        Ok(()) => SmsGatewayStatus {
            configured: true,
            reachable: true,
            message: "Termux SMS gateway is online.".to_string(),
        },
        Err(err) => SmsGatewayStatus {
            configured: true,
            reachable: false,
            message: err,
        },
    }
}

/// Sends an SMS via the provided gateway and always records `SENT` or `FAILED` in `sms_logs`.
pub async fn send_and_log_sms(
    pool: &SqlitePool,
    gateway: Option<&dyn SmsGateway>,
    order_id: Option<i64>,
    phone_number: &str,
    message: &str,
    sms_type: &str,
    sent_by: Option<i64>,
) -> Result<SendSmsResult, AppError> {
    let normalized_type = if ALLOWED_SMS_TYPES.contains(&sms_type) {
        sms_type
    } else {
        "CUSTOM_NOTIFICATION"
    };
    let phone = phone_number.trim();
    let text = message.trim();

    if phone.is_empty() {
        return Err(AppError::Validation {
            field: "phone_number".to_string(),
            message: "Phone number is required.".to_string(),
        });
    }
    if text.is_empty() {
        return Err(AppError::Validation {
            field: "message".to_string(),
            message: "SMS message cannot be empty.".to_string(),
        });
    }

    let Some(gw) = gateway else {
        let err_msg = "Termux SMS gateway is not configured (TERMUX_SERVER_URL missing).";
        sms_log_repo::insert_sms_log(
            pool,
            NewSmsLog {
                order_id,
                reference_id: "LOCAL_TERMUX",
                phone_number: phone,
                message: text,
                sms_type: normalized_type,
                provider: "TERMUX",
                status: "FAILED",
                error_message: Some(err_msg),
                sent_by,
            },
        )
        .await?;
        return Ok(SendSmsResult {
            sent: false,
            reference_id: None,
            error_message: Some(err_msg.to_string()),
        });
    };

    match gw.send(phone, text).await {
        Ok(delivery) => {
            sms_log_repo::insert_sms_log(
                pool,
                NewSmsLog {
                    order_id,
                    reference_id: &delivery.reference_id,
                    phone_number: phone,
                    message: text,
                    sms_type: normalized_type,
                    provider: &delivery.provider,
                    status: "SENT",
                    error_message: None,
                    sent_by,
                },
            )
            .await?;
            Ok(SendSmsResult {
                sent: true,
                reference_id: Some(delivery.reference_id),
                error_message: None,
            })
        }
        Err(err_msg) => {
            sms_log_repo::insert_sms_log(
                pool,
                NewSmsLog {
                    order_id,
                    reference_id: "LOCAL_TERMUX",
                    phone_number: phone,
                    message: text,
                    sms_type: normalized_type,
                    provider: "TERMUX",
                    status: "FAILED",
                    error_message: Some(&err_msg),
                    sent_by,
                },
            )
            .await?;
            Ok(SendSmsResult {
                sent: false,
                reference_id: None,
                error_message: Some(err_msg),
            })
        }
    }
}

/// Best-effort automatic SMS trigger after an order transitions to
/// `READY_FOR_PICKUP` or `READY_FOR_DELIVERY`.
/// Never fails the order transition if the phone gateway is offline.
pub async fn notify_order_status_best_effort(
    pool: &SqlitePool,
    order_id: i64,
    first_name: &str,
    phone_number: &str,
    new_status: OrderStatus,
    sent_by: Option<i64>,
) {
    let Some((sms_type, message)) = format_status_sms(first_name, new_status) else {
        return;
    };

    let configured_gw = match TermuxSmsGateway::from_env_and_keyring() {
        Some(Ok(gw)) => Some(gw),
        Some(Err(err)) => {
            tracing::warn!(order_id, error = %err, "Skipping SMS: invalid Termux config");
            None
        }
        None => None,
    };

    let gw_ref: Option<&dyn SmsGateway> = configured_gw.as_ref().map(|g| g as &dyn SmsGateway);
    if let Err(err) = send_and_log_sms(
        pool,
        gw_ref,
        Some(order_id),
        phone_number,
        &message,
        sms_type,
        sent_by,
    )
    .await
    {
        tracing::warn!(order_id, error = %err, "Failed to log order-status SMS attempt");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::init_in_memory_pool;
    use crate::infra::sms::SmsDeliveryResult;
    use async_trait::async_trait;

    struct MockSmsGateway {
        should_succeed: bool,
    }

    #[async_trait]
    impl SmsGateway for MockSmsGateway {
        async fn health_check(&self) -> Result<(), String> {
            if self.should_succeed {
                Ok(())
            } else {
                Err("offline".to_string())
            }
        }

        async fn send(&self, _phone: &str, _message: &str) -> Result<SmsDeliveryResult, String> {
            if self.should_succeed {
                Ok(SmsDeliveryResult {
                    reference_id: "TRX-MOCK-1".to_string(),
                    provider: "TERMUX".to_string(),
                })
            } else {
                Err("phone unreachable".to_string())
            }
        }
    }

    #[test]
    fn formats_only_ready_statuses() {
        let (t1, m1) = format_status_sms("Ana", OrderStatus::ReadyForPickup).unwrap();
        assert_eq!(t1, "READY_FOR_PICKUP");
        assert_eq!(m1, "Hello Ana, your laundry is ready for pickup!");

        let (t2, m2) = format_status_sms("Ana", OrderStatus::ReadyForDelivery).unwrap();
        assert_eq!(t2, "OUT_FOR_DELIVERY");
        assert_eq!(m2, "Hello Ana, your laundry is out for delivery!");

        assert!(format_status_sms("Ana", OrderStatus::Ongoing).is_none());
        assert!(format_status_sms("Ana", OrderStatus::Completed).is_none());
    }

    #[tokio::test]
    async fn logs_sent_and_failed_attempts() {
        let pool = init_in_memory_pool().await.expect("pool");
        let ok_gw = MockSmsGateway {
            should_succeed: true,
        };
        let fail_gw = MockSmsGateway {
            should_succeed: false,
        };

        let r1 = send_and_log_sms(
            &pool,
            Some(&ok_gw),
            None,
            "09171234567",
            "Ready!",
            "READY_FOR_PICKUP",
            None,
        )
        .await
        .expect("ok send");
        assert!(r1.sent);
        assert_eq!(r1.reference_id.as_deref(), Some("TRX-MOCK-1"));

        let r2 = send_and_log_sms(
            &pool,
            Some(&fail_gw),
            None,
            "09171234567",
            "Ready!",
            "OUT_FOR_DELIVERY",
            None,
        )
        .await
        .expect("fail send logged");
        assert!(!r2.sent);
        assert_eq!(r2.error_message.as_deref(), Some("phone unreachable"));

        let counts: (i64, i64) = sqlx::query_as(
            "SELECT \
                SUM(CASE WHEN status = 'SENT' THEN 1 ELSE 0 END), \
                SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) \
             FROM sms_logs",
        )
        .fetch_one(&pool)
        .await
        .expect("counts");
        assert_eq!(counts, (1, 1));
    }
}
