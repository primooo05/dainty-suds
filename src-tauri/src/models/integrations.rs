use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct BackupSettingsRow {
    pub backup_location: String,
    pub auto_backup_enabled: bool,
    pub backup_frequency: String,
    pub hourly_interval: i32,
    pub last_backup_at: Option<String>,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct UpdateBackupSettingsRequest {
    pub backup_location: String,
    pub auto_backup_enabled: bool,
    pub backup_frequency: String,
    pub hourly_interval: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct BackupHistoryRow {
    pub id: i32,
    pub timestamp_start: String,
    pub timestamp_end: Option<String>,
    pub status: String,
    pub backup_name: String,
    pub backup_size: Option<i32>,
    pub file_location: String,
    pub backup_type: String,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct SmsGatewayStatus {
    pub configured: bool,
    pub reachable: bool,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize, Type)]
pub struct SendSmsRequest {
    pub order_id: Option<i32>,
    pub phone_number: String,
    pub message: String,
    pub sms_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct SendSmsResult {
    pub sent: bool,
    pub reference_id: Option<String>,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Type)]
pub struct ReceiptExportResult {
    pub order_id: i32,
    pub html: String,
    pub saved_path: String,
}
