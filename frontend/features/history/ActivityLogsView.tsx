import { useMemo } from "react";
import type { AuditLogRow_Serialize } from "@/bindings";
import {
  Alert,
  Badge,
  Card,
  DataTable,
  type DataTableColumnDef,
  FilterBar,
  PaginationControls,
} from "@/components/ui";
import { formatDateTimeWithSeconds, formatPhp } from "@/lib/format";
import { HistorySubpageHeader } from "./HistorySubpageHeader";
import { type HistoryView, useAuditLogs } from "./useHistory";

function formatAuditDetails(details: string | null): string {
  if (!details) return "—";
  return details
    .replace(/delta=(-?\d+)/g, (_, num: string) => {
      const value = Number.parseInt(num, 10);
      return `qty=${value > 0 ? `+${value}` : value}`;
    })
    .replace(/total_centavos=(\d+)/g, (_, num: string) => {
      return `total=${formatPhp(Number.parseInt(num, 10))}`;
    })
    .replace(/discount_centavos=(\d+)/g, (_, num: string) => {
      return `discount=${formatPhp(Number.parseInt(num, 10))}`;
    });
}

interface ActivityLogsViewProps {
  onNavigate: (view: HistoryView) => void;
}

const CATEGORIES = [
  "AUTH",
  "ACCOUNT",
  "INVENTORY",
  "ORDER",
  "CUSTOMER",
  "BACKUP",
  "SETTINGS",
];

export function ActivityLogsView({ onNavigate }: ActivityLogsViewProps) {
  const logs = useAuditLogs();

  const columns = useMemo<DataTableColumnDef<AuditLogRow_Serialize>[]>(
    () => [
      { accessorKey: "id", header: "ID" },
      { accessorKey: "actor_name", header: "Actor" },
      {
        accessorKey: "actor_role",
        header: "Role",
        cell: ({ row }) => (
          <Badge
            tone={
              row.original.actor_role === "ADMIN"
                ? "rose"
                : row.original.actor_role === "CASHIER"
                  ? "info"
                  : "success"
            }
          >
            {row.original.actor_role}
          </Badge>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => <Badge tone="info">{row.original.category}</Badge>,
      },
      {
        accessorKey: "action",
        header: "Action",
        cell: ({ row }) => (
          <span className="font-semibold text-[#111827] text-xs">
            {row.original.action}
          </span>
        ),
      },
      {
        accessorKey: "details",
        header: "Details",
        cell: ({ row }) => (
          <span className="text-xs text-[#4B5563]">
            {formatAuditDetails(row.original.details)}
          </span>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs text-[#6B7280] whitespace-nowrap">
            {formatDateTimeWithSeconds(row.original.created_at)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-5">
      <HistorySubpageHeader
        activeView="ACTIVITY"
        title="Activity Logs"
        subtitle="Monitor all user actions, logins, updates, and system changes."
        loading={logs.loading}
        onNavigate={onNavigate}
        onRefresh={logs.refresh}
      />

      {logs.error && <Alert tone="error">{logs.error}</Alert>}

      <Card className="p-5 flex flex-col gap-4">
        <FilterBar
          search={logs.search}
          onSearchChange={logs.setSearch}
          searchPlaceholder="Search actor, action, details..."
          onClearAll={logs.resetFilters}
          filters={[
            {
              kind: "select",
              key: "category",
              label: "Category",
              hint: "action category",
              value: logs.category,
              options: [
                { value: "ALL", label: "All Categories" },
                ...CATEGORIES.map((cat) => ({ value: cat, label: cat })),
              ],
              onChange: logs.setCategory,
            },
            {
              kind: "select",
              key: "role",
              label: "Role",
              hint: "actor role",
              value: logs.actorRole,
              options: [
                { value: "ALL", label: "All Roles" },
                { value: "ADMIN", label: "Admin" },
                { value: "CASHIER", label: "Cashier" },
                { value: "SYSTEM", label: "System" },
              ],
              onChange: logs.setActorRole,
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
          <Alert tone="info">Loading activity logs...</Alert>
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
                emptyMessage="No activity logs match the current filters."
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
