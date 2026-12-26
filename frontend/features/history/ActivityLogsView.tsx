import { FilterX } from "lucide-react";
import { useMemo } from "react";
import type { AuditLogRow_Serialize } from "@/bindings";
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
} from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { HistorySubpageHeader } from "./HistorySubpageHeader";
import { type HistoryView, useAuditLogs } from "./useHistory";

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
            {row.original.details ?? "—"}
          </span>
        ),
      },
      {
        accessorKey: "created_at",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs text-[#6B7280] whitespace-nowrap">
            {formatDateTime(row.original.created_at)}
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
        <div className="flex flex-wrap items-center gap-3">
          <Input
            placeholder="Search actor, action, details..."
            className="w-64"
            value={logs.search}
            onChange={(e) => logs.setSearch(e.target.value)}
          />
          <Select
            className="w-40"
            value={logs.category}
            onChange={(e) => logs.setCategory(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
          <Select
            className="w-36"
            value={logs.actorRole}
            onChange={(e) => logs.setActorRole(e.target.value)}
          >
            <option value="ALL">All Roles</option>
            <option value="ADMIN">Admin</option>
            <option value="CASHIER">Cashier</option>
            <option value="SYSTEM">System</option>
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
          <Alert tone="info">Loading activity logs...</Alert>
        ) : (
          <DataTable
            data={logs.data.items}
            columns={columns}
            emptyMessage="No activity logs match the current filters."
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
