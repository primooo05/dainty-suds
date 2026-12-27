import { Banknote, CheckCircle2, Clock, ReceiptText } from "lucide-react";
import { useMemo, useState } from "react";
import type { TransactionHistoryRow } from "@/bindings";
import {
  Alert,
  Badge,
  Card,
  DataTable,
  type DataTableColumnDef,
  FilterBar,
  PaginationControls,
  StatCard,
} from "@/components/ui";
import { formatDateTimeWithSeconds, formatPhp } from "@/lib/format";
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

type TransactionCardKey = "ALL" | "COMPLETED";

export function TransactionLogsView({ onNavigate }: TransactionLogsViewProps) {
  const logs = useTransactionLogs();
  const [activeCard, setActiveCard] = useState<TransactionCardKey | null>(null);

  const handleCardClick = (card: TransactionCardKey) => {
    if (activeCard === card) {
      setActiveCard(null);
      logs.setStatus("ALL");
      return;
    }
    setActiveCard(card);
    logs.setStatus(card);
  };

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
            {formatDateTimeWithSeconds(row.original.transaction_date)}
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
          active={activeCard === "ALL"}
          onClick={() => handleCardClick("ALL")}
        />
        <StatCard
          label="Completed"
          value={logs.stats.completed_count.toLocaleString()}
          icon={CheckCircle2}
          accentClass="border-l-4 border-l-[#8556fd]"
          iconClass="bg-[#ece6ff] text-[#a727d9]"
          active={activeCard === "COMPLETED"}
          onClick={() => handleCardClick("COMPLETED")}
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
        <FilterBar
          search={logs.search}
          onSearchChange={logs.setSearch}
          searchPlaceholder="Search order #, customer, service, ref..."
          onClearAll={() => {
            setActiveCard(null);
            logs.resetFilters();
          }}
          filters={[
            {
              kind: "select",
              key: "payment",
              label: "Payment",
              hint: "payment method",
              value: logs.paymentMethod,
              options: [
                { value: "ALL", label: "All Payments" },
                { value: "CASH", label: "Cash" },
                { value: "GCASH", label: "GCash" },
              ],
              onChange: logs.setPaymentMethod,
            },
            {
              kind: "select",
              key: "status",
              label: "Status",
              hint: "order status",
              value: logs.status,
              options: [
                { value: "ALL", label: "All Status" },
                { value: "RECEIVED", label: "Received" },
                { value: "ONGOING", label: "Ongoing" },
                { value: "READY_FOR_PICKUP", label: "Ready for Pickup" },
                { value: "READY_FOR_DELIVERY", label: "Ready for Delivery" },
                { value: "COMPLETED", label: "Completed" },
              ],
              onChange: (next) => {
                logs.setStatus(next);
                setActiveCard(next === "COMPLETED" ? "COMPLETED" : null);
              },
            },
            {
              kind: "date-range",
              key: "date",
              from: logs.dateFrom,
              to: logs.dateTo,
              onChange: (from, to) => {
                logs.setDateFrom(from);
                logs.setDateTo(to);
              },
            },
          ]}
        />

        {logs.loading && !logs.hasLoaded ? (
          <Alert tone="info">Loading transactions...</Alert>
        ) : (
          <div className="relative">
            {logs.loading && (
              <div className="mb-2 text-xs text-[#6B7280]">Refreshing...</div>
            )}
            <div
              className={logs.loading ? "opacity-60 transition-opacity" : ""}
            >
              <DataTable
                data={logs.data.items}
                columns={columns}
                emptyMessage="No transactions match the current filters."
              />
            </div>
          </div>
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
