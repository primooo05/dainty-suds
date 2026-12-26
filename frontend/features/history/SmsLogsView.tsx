import {
  CheckCircle2,
  FilterX,
  MessageSquare,
  Percent,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { useMemo } from "react";
import type { SmsLogRow_Serialize } from "@/bindings";
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  type DataTableColumnDef,
  Input,
  PaginationControls,
  Select,
  StatCard,
} from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { HistorySubpageHeader } from "./HistorySubpageHeader";
import { type HistoryView, useSmsLogs } from "./useHistory";

interface SmsLogsViewProps {
  onNavigate: (view: HistoryView) => void;
}

export function SmsLogsView({ onNavigate }: SmsLogsViewProps) {
  const logs = useSmsLogs();

  const columns = useMemo<DataTableColumnDef<SmsLogRow_Serialize>[]>(
    () => [
      {
        accessorKey: "order_id",
        header: "Order #",
        cell: ({ row }) =>
          row.original.order_id !== null ? `#${row.original.order_id}` : "—",
      },
      {
        accessorKey: "recipient_name",
        header: "Recipient",
        cell: ({ row }) => row.original.recipient_name ?? "Customer",
      },
      { accessorKey: "phone_number", header: "Phone" },
      {
        accessorKey: "sms_type",
        header: "Type",
        cell: ({ row }) => (
          <Badge tone="info">
            {row.original.sms_type.replaceAll("_", " ")}
          </Badge>
        ),
      },
      {
        accessorKey: "message",
        header: "Message",
        cell: ({ row }) => (
          <span className="text-xs text-[#4B5563] line-clamp-2 max-w-xs">
            {row.original.message}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={row.original.status === "SENT" ? "success" : "danger"}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        accessorKey: "sent_at",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs text-[#6B7280] whitespace-nowrap">
            {formatDateTime(row.original.sent_at)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: () => (
          <Button
            variant="secondary"
            size="sm"
            disabled
            title="SMS resend is read-only until Termux gateway integration (Phase 5)."
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Resend
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-5">
      <HistorySubpageHeader
        activeView="SMS"
        title="SMS Logs"
        subtitle="Track all SMS notifications sent to customers about orders."
        loading={logs.loading}
        onNavigate={onNavigate}
        onRefresh={logs.refresh}
      />

      <Alert tone="info">
        Read-only view — live SMS sending and the Resend action will be enabled
        in Phase 5 once the Termux gateway is connected.
      </Alert>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Messages"
          value={logs.stats.total_count.toLocaleString()}
          icon={MessageSquare}
          accentClass="border-l-4 border-l-[#8556fd]"
          iconClass="bg-[#F3E5F5] text-[#8B5CF6]"
          active={logs.status === "ALL"}
          onClick={() => logs.setStatus("ALL")}
        />
        <StatCard
          label="Sent"
          value={logs.stats.sent_count.toLocaleString()}
          icon={CheckCircle2}
          accentClass="border-l-4 border-l-[#10B981]"
          iconClass="bg-[#E8F5E9] text-[#0e7a4b]"
          active={logs.status === "SENT"}
          onClick={() =>
            logs.setStatus(logs.status === "SENT" ? "ALL" : "SENT")
          }
        />
        <StatCard
          label="Failed"
          value={logs.stats.failed_count.toLocaleString()}
          icon={XCircle}
          accentClass="border-l-4 border-l-[#ff5a5a]"
          iconClass="bg-[#ffd2d2] text-[#d92727]"
          active={logs.status === "FAILED"}
          onClick={() =>
            logs.setStatus(logs.status === "FAILED" ? "ALL" : "FAILED")
          }
        />
        <StatCard
          label="Success Rate"
          value={`${(logs.stats.success_rate ?? 0).toFixed(1)}%`}
          icon={Percent}
          accentClass="border-l-4 border-l-[#3A7AFE]"
          iconClass="bg-[#EFF6FF] text-[#2794d9]"
        />
      </div>

      {logs.error && <Alert tone="error">{logs.error}</Alert>}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder="Search order #, phone, message..."
            className="w-64"
            value={logs.search}
            onChange={(e) => logs.setSearch(e.target.value)}
          />
          <Select
            className="w-36"
            value={logs.status}
            onChange={(e) => logs.setStatus(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="SENT">Sent</option>
            <option value="FAILED">Failed</option>
          </Select>
          <Select
            className="w-48"
            value={logs.smsType}
            onChange={(e) => logs.setSmsType(e.target.value)}
          >
            <option value="ALL">All Types</option>
            <option value="READY_FOR_PICKUP">Ready for Pickup</option>
            <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
            <option value="CUSTOM_NOTIFICATION">Custom Notification</option>
          </Select>
          <Input
            type="date"
            aria-label="Date from"
            className="w-40"
            value={logs.dateFrom}
            onChange={(e) => logs.setDateFrom(e.target.value)}
          />
          <Input
            type="date"
            aria-label="Date to"
            className="w-40"
            value={logs.dateTo}
            onChange={(e) => logs.setDateTo(e.target.value)}
          />
          <Button variant="secondary" size="sm" onClick={logs.resetFilters}>
            <FilterX className="w-4 h-4" aria-hidden="true" />
            Clear
          </Button>
        </div>

        {logs.loading ? (
          <Alert tone="info">Loading SMS logs...</Alert>
        ) : (
          <DataTable
            data={logs.data.items}
            columns={columns}
            emptyMessage="No SMS logs recorded yet. Termux gateway connects in Phase 5."
          />
        )}

        <PaginationControls
          page={logs.data.page}
          totalPages={logs.data.total_pages}
          totalItems={logs.data.total_items}
          disabled={logs.loading}
          onPageChange={logs.setPage}
        />
      </Card>
    </div>
  );
}
