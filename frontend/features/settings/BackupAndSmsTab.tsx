import {
  DatabaseBackup,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
} from "lucide-react";
import { useMemo } from "react";
import type { BackupHistoryRow_Serialize } from "@/bindings";
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  type DataTableColumnDef,
  Field,
  Input,
  Select,
} from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { useBackupAndSms } from "./useBackupAndSms";

const FREQUENCY_OPTIONS = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "HOURLY", label: "Hourly" },
  { value: "NEVER", label: "Never" },
];

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function BackupAndSmsTab() {
  const {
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
  } = useBackupAndSms();

  const columns = useMemo<DataTableColumnDef<BackupHistoryRow_Serialize>[]>(
    () => [
      {
        id: "timestamp",
        accessorKey: "timestamp_start",
        header: "Created",
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {formatDateTime(row.original.timestamp_start)}
          </span>
        ),
      },
      {
        id: "backup_name",
        accessorKey: "backup_name",
        header: "File",
      },
      {
        id: "size",
        accessorKey: "backup_size",
        header: "Size",
        cell: ({ row }) => formatBytes(row.original.backup_size),
      },
      {
        id: "type",
        accessorKey: "backup_type",
        header: "Type",
        cell: ({ row }) => (
          <Badge tone="neutral">{row.original.backup_type}</Badge>
        ),
      },
      {
        id: "status",
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            tone={row.original.status === "SUCCESS" ? "success" : "danger"}
          >
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: "notes",
        accessorKey: "notes",
        header: "Notes",
        cell: ({ row }) => row.original.notes ?? "—",
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="m-0 flex items-center gap-2 text-base font-bold text-[#111827]">
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
                Termux SMS Gateway
              </h3>
              <p className="m-0 mt-1 text-xs text-[#6B7280]">
                Reads TERMUX_SERVER_URL and TERMUX_API_TOKEN from keyring or
                .env.
              </p>
            </div>
            <Button
              variant="secondary"
              disabled={checkingSms}
              onClick={() => void handleCheckSmsGateway()}
            >
              {checkingSms ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              Check Status
            </Button>
          </div>

          {smsStatus && (
            <Alert
              tone={
                smsStatus.reachable
                  ? "success"
                  : smsStatus.configured
                    ? "error"
                    : "info"
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span>{smsStatus.message}</span>
                <Badge
                  tone={
                    smsStatus.reachable
                      ? "success"
                      : smsStatus.configured
                        ? "danger"
                        : "neutral"
                  }
                >
                  {smsStatus.reachable
                    ? "Online"
                    : smsStatus.configured
                      ? "Offline"
                      : "Unconfigured"}
                </Badge>
              </div>
            </Alert>
          )}

          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => void handleSendTestSms(e)}
          >
            <Field label="Test Phone Number">
              <Input
                placeholder="09171234567"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                disabled={sendingTestSms}
              />
            </Field>
            <Field label="Message">
              <Input
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                disabled={sendingTestSms}
              />
            </Field>
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={
                  sendingTestSms || !testPhone.trim() || !testMessage.trim()
                }
              >
                {sendingTestSms ? (
                  <Loader2
                    className="w-4 h-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Send className="w-4 h-4" aria-hidden="true" />
                )}
                Send Test SMS
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="m-0 flex items-center gap-2 text-base font-bold text-[#111827]">
                <DatabaseBackup className="w-4 h-4" aria-hidden="true" />
                SQLite Database Backup
              </h3>
              <p className="m-0 mt-1 text-xs text-[#6B7280]">
                Last backup:{" "}
                {lastBackupAt ? formatDateTime(lastBackupAt) : "Never"}
              </p>
            </div>
            <Button
              disabled={runningBackup || loading}
              onClick={() => void handleRunBackup()}
            >
              {runningBackup ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <DatabaseBackup className="w-4 h-4" aria-hidden="true" />
              )}
              Run Backup Now
            </Button>
          </div>

          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => void handleSaveSettings(e)}
          >
            <Field label="Backup Folder Path">
              <Input
                value={backupLocation}
                onChange={(e) => setBackupLocation(e.target.value)}
                disabled={savingSettings || loading}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Frequency">
                <Select
                  value={backupFrequency}
                  onValueChange={setBackupFrequency}
                  disabled={savingSettings || loading}
                >
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Hourly Interval (1–24)">
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={hourlyInterval}
                  onChange={(e) => setHourlyInterval(e.target.value)}
                  disabled={savingSettings || loading}
                />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={autoBackupEnabled}
                onChange={(e) => setAutoBackupEnabled(e.target.checked)}
                disabled={savingSettings || loading}
              />
              Enable scheduled backup flag (scheduler coming in packaging
              update)
            </label>
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="secondary"
                disabled={savingSettings || loading}
              >
                {savingSettings ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </form>
        </Card>
      </div>

      <Card className="p-5 flex flex-col gap-3">
        <h3 className="m-0 text-base font-bold text-[#111827]">
          Backup History
        </h3>
        <DataTable
          columns={columns}
          data={history}
          emptyMessage={
            loading
              ? "Loading backup history..."
              : "No backups yet. Click Run Backup Now to create a verified SQLite snapshot."
          }
        />
      </Card>
    </div>
  );
}
