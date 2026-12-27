import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  type BackupHistoryRow_Serialize,
  commands,
  type SmsGatewayStatus,
} from "@/bindings";
import { useToast } from "@/components/ui";

export function useBackupAndSms() {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [history, setHistory] = useState<BackupHistoryRow_Serialize[]>([]);

  const [backupLocation, setBackupLocation] = useState("");
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(false);
  const [backupFrequency, setBackupFrequency] = useState("DAILY");
  const [hourlyInterval, setHourlyInterval] = useState("6");
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  const [smsStatus, setSmsStatus] = useState<SmsGatewayStatus | null>(null);
  const [checkingSms, setCheckingSms] = useState(false);
  const [sendingTestSms, setSendingTestSms] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState(
    "Test SMS from Dainty Suds POS.",
  );

  const loadBackupData = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, historyRes] = await Promise.all([
        commands.getBackupSettings(),
        commands.listBackupHistory(50),
      ]);
      if (settingsRes.status === "ok") {
        setBackupLocation(settingsRes.data.backup_location);
        setAutoBackupEnabled(settingsRes.data.auto_backup_enabled);
        setBackupFrequency(settingsRes.data.backup_frequency);
        setHourlyInterval(String(settingsRes.data.hourly_interval));
        setLastBackupAt(settingsRes.data.last_backup_at);
      } else {
        toast.error(
          "Failed to load backup settings",
          settingsRes.error.message,
        );
      }
      if (historyRes.status === "ok") {
        setHistory(historyRes.data);
      } else {
        toast.error("Failed to load backup history", historyRes.error.message);
      }
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadBackupData();
  }, [loadBackupData]);

  const handleSaveSettings = async (event: FormEvent) => {
    event.preventDefault();
    const parsedInterval = Number.parseInt(hourlyInterval, 10);
    setSavingSettings(true);
    try {
      const res = await commands.updateBackupSettings({
        backup_location: backupLocation.trim(),
        auto_backup_enabled: autoBackupEnabled,
        backup_frequency: backupFrequency,
        hourly_interval: Number.isFinite(parsedInterval) ? parsedInterval : 6,
      });
      if (res.status === "ok") {
        setBackupLocation(res.data.backup_location);
        setAutoBackupEnabled(res.data.auto_backup_enabled);
        setBackupFrequency(res.data.backup_frequency);
        setHourlyInterval(String(res.data.hourly_interval));
        setLastBackupAt(res.data.last_backup_at);
        toast.success("Backup settings saved");
      } else {
        toast.error("Could not save settings", res.error.message);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRunBackup = async () => {
    setRunningBackup(true);
    try {
      const overridePath = backupLocation.trim() || null;
      const res = await commands.runBackupNow(overridePath);
      if (res.status === "ok") {
        setLastBackupAt(res.data.timestamp_end ?? res.data.timestamp_start);
        setHistory((prev) => [res.data, ...prev]);
        toast.success("Backup completed", res.data.file_location);
      } else {
        toast.error("Backup failed", res.error.message);
        void loadBackupData();
      }
    } finally {
      setRunningBackup(false);
    }
  };

  const handleCheckSmsGateway = async () => {
    setCheckingSms(true);
    try {
      const res = await commands.checkSmsGateway();
      if (res.status === "ok") {
        setSmsStatus(res.data);
      } else {
        toast.error("Gateway check failed", res.error.message);
      }
    } finally {
      setCheckingSms(false);
    }
  };

  const handleSendTestSms = async (event: FormEvent) => {
    event.preventDefault();
    setSendingTestSms(true);
    try {
      const res = await commands.sendSms({
        order_id: null,
        phone_number: testPhone.trim(),
        message: testMessage.trim(),
        sms_type: "CUSTOM_NOTIFICATION",
      });
      if (res.status === "ok") {
        if (res.data.sent) {
          toast.success(
            "Test SMS sent",
            res.data.reference_id ?? "Accepted by Termux gateway",
          );
        } else {
          toast.error(
            "Test SMS failed",
            res.data.error_message ?? "Gateway rejected request.",
          );
        }
      } else {
        toast.error("SMS request error", res.error.message);
      }
    } finally {
      setSendingTestSms(false);
    }
  };

  return {
    loading,
    savingSettings,
    runningBackup,
    history,
    backupLocation,
    setBackupLocation,
    autoBackupEnabled,
    setAutoBackupEnabled,
    backupFrequency,
    setBackupFrequency,
    hourlyInterval,
    setHourlyInterval,
    lastBackupAt,
    smsStatus,
    checkingSms,
    sendingTestSms,
    testPhone,
    setTestPhone,
    testMessage,
    setTestMessage,
    handleSaveSettings,
    handleRunBackup,
    handleCheckSmsGateway,
    handleSendTestSms,
  };
}
