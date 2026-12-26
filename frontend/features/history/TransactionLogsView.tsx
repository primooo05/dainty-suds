import {
  Banknote,
  CheckCircle2,
  Clock,
  FilterX,
  ReceiptText,
} from "lucide-react";
import { useMemo } from "react";
import type { TransactionHistoryRow } from "@/bindings";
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
import { formatDateTime, formatPhp } from "@/lib/format";
import { HistorySubpageHeader } from "./HistorySubpageHeader";
import { type HistoryView, useTransactionLogs } from "./useHistory";

interface TransactionLogsViewProps {
  onNavigate: (view: HistoryView) => void;
}

const STATUS_BADGE: Record<string, "success" | "info" | "rose" | "danger"> = {
  COMPLETED: "success",
  READY_FOR_PICKUP: "rose",
  READY_FOR_DELIVERY: "rose",
  ONGOING: "info",
  RECEIVED: "info",
};

export function TransactionLogsView({ onNavigate }: TransactionLogsViewProps) {
  const logs = useTransactionLogs();

  const columns = useMemo<DataTableColumnDef<TransactionHistoryRow>[]>(
    () => [
      {
        accessorKey: "order_id",
        header: "Order #",
        cell: ({ row }) => (
          <span className="font-bold text-[#111827]">
            #{row.original.order_id}
          </span>
        ),
      },
      { accessorKey: "customer_name", header: "Customer" },
      { accessorKey: "service_name", header: "Service" },
      {
        accessorKey: "amount_centavos",
        header: "Amount",
        cell: ({ row }) => (
          <span className="font-semibold text-[#0e7a4b]">
            {formatPhp(row.original.amount_centavos)}
          </span>
        ),
      },
      {
        accessorKey: "payment_method",
        header: "Payment",
        cell: ({ row }) => (
          <Badge
            tone={row.original.payment_method === "GCASH" ? "info" : "success"}
          >
            {row.original.payment_method}
          </Badge>
        ),
      },
      {
        accessorKey: "order_status",
        header: "Status",
        cell: ({ row }) => {
          const st = row.original.order_status;
          return (
            <Badge tone={STATUS_BADGE[st] ?? "info"}>
              {st.replaceAll("_", " ")}
            </Badge>
          );
        },
      },
      {
        accessorKey: "transaction_date",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs text-[#6B7280]">
            {formatDateTime(row.original.transaction_date)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-5">
      <HistorySubpageHeader
        activeView="TRANSACTIONS"
        title="Transaction Logs"
        subtitle="View payment history, order transactions, and financial records."
        loading={logs.loading}
        onNavigate={onNavigate}
        onRefresh={logs.refresh}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Revenue"
          value={formatPhp(logs.stats.total_revenue_centavos)}
          icon={Banknote}
          accentClass="border-l-4 border-l-[#10B981]"
          iconClass="bg-[#E8F5E9] text-[#0e7a4b]"
        />
        <StatCard
          label="Total Transactions"
          value={logs.stats.total_count.toLocaleString()}
          icon={ReceiptText}
          accentClass="border-l-4 border-l-[#3A7AFE]"
          iconClass="bg-[#EFF6FF] text-[#2794d9]"
          active={logs.status === "ALL"}
          onClick={() => logs.setStatus("ALL")}
        />
        <StatCard
          label="Completed"
          value={logs.stats.completed_count.toLocaleString()}
          icon={CheckCircle2}
          accentClass="border-l-4 border-l-[#8556fd]"
          iconClass="bg-[#ece6ff] text-[#a727d9]"
          active={logs.status === "COMPLETED"}
          onClick={() =>
            logs.setStatus(logs.status === "COMPLETED" ? "ALL" : "COMPLETED")
          }
        />
        <StatCard
          label="Pending"
          value={logs.stats.pending_count.toLocaleString()}
          icon={Clock}
          accentClass="border-l-4 border-l-[#f59e0b]"
          iconClass="bg-[#FFF3E0] text-[#b45309]"
        />
      </div>

      {logs.error && <Alert tone="error">{logs.error}</Alert>}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder="Search order #, customer, service, ref..."
            className="w-64"
            value={logs.search}
            onChange={(e) => logs.setSearch(e.target.value)}
          />
          <Select
            className="w-36"
            value={logs.paymentMethod}
            onChange={(e) => logs.setPaymentMethod(e.target.value)}
          >
            <option value="ALL">All Payments</option>
            <option value="CASH">Cash</option>
            <option value="GCASH">GCash</option>
          </Select>
          <Select
            className="w-44"
            value={logs.status}
            onChange={(e) => logs.setStatus(e.target.value)}
          >
            <option value="ALL">All Status</option>
            <option value="RECEIVED">Received</option>
            <option value="ONGOING">Ongoing</option>
            <option value="READY_FOR_PICKUP">Ready for Pickup</option>
            <option value="READY_FOR_DELIVERY">Ready for Delivery</option>
            <option value="COMPLETED">Completed</option>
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
          <Alert tone="info">Loading transactions...</Alert>
        ) : (
          <DataTable
            data={logs.data.items}
            columns={columns}
            emptyMessage="No transactions match the current filters."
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
