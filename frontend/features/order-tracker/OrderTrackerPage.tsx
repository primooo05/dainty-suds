import {
  Check,
  ClipboardList,
  Droplets,
  PackageCheck,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { Session, TrackedOrderRow_Serialize } from "@/bindings";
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
import { getModulePermission } from "@/features/auth/rbac";
import { formatDateTime, formatPhp } from "@/lib/format";
import { OrderDetailModal } from "./OrderDetailModal";
import { DELIVERY_TYPE_LABELS, ORDER_STATUS_META } from "./orderStatus";
import { useTrackedOrders } from "./useTrackedOrders";

const ORDERS_PAGE_SIZE = 4;

interface OrderTrackerPageProps {
  session: Session;
}

type TrackerFilter =
  "ALL" | "ACTIVE" | "RECEIVED" | "ONGOING" | "READY" | "COMPLETED";

type TrackerCardKey = "RECEIVED" | "ONGOING" | "READY" | "COMPLETED";

function matchesFilter(
  order: TrackedOrderRow_Serialize,
  filter: TrackerFilter,
): boolean {
  switch (filter) {
    case "ALL":
      return true;
    case "ACTIVE":
      return order.status !== "COMPLETED";
    case "RECEIVED":
      return order.status === "RECEIVED";
    case "ONGOING":
      return order.status === "ONGOING";
    case "READY":
      return (
        order.status === "READY_FOR_PICKUP" ||
        order.status === "READY_FOR_DELIVERY"
      );
    case "COMPLETED":
      return order.status === "COMPLETED";
  }
}

export function OrderTrackerPage({ session }: OrderTrackerPageProps) {
  const tracker = useTrackedOrders();
  const permission = getModulePermission(session.role, "TRACKING");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TrackerFilter>("ALL");
  const [activeCard, setActiveCard] = useState<TrackerCardKey | null>(null);
  const filterKey = `${search}|${statusFilter}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (nextPage: number) =>
    setPageState({ key: filterKey, page: nextPage });
  const [selectedOrder, setSelectedOrder] =
    useState<TrackedOrderRow_Serialize | null>(null);

  const counts = useMemo(() => {
    let received = 0;
    let ongoing = 0;
    let ready = 0;
    let completed = 0;
    for (const o of tracker.orders) {
      if (o.status === "RECEIVED") received += 1;
      else if (o.status === "ONGOING") ongoing += 1;
      else if (
        o.status === "READY_FOR_PICKUP" ||
        o.status === "READY_FOR_DELIVERY"
      )
        ready += 1;
      else if (o.status === "COMPLETED") completed += 1;
    }
    return { received, ongoing, ready, completed };
  }, [tracker.orders]);

  const handleCardClick = (card: TrackerCardKey) => {
    if (activeCard === card) {
      setActiveCard(null);
      setStatusFilter("ALL");
      return;
    }
    setActiveCard(card);
    setStatusFilter(card);
  };

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tracker.orders.filter((o) => {
      if (!matchesFilter(o, statusFilter)) return false;
      if (!term) return true;
      return (
        String(o.order_id).includes(term) ||
        o.customer_name.toLowerCase().includes(term) ||
        o.customer_phone.toLowerCase().includes(term) ||
        o.service_name.toLowerCase().includes(term) ||
        (o.machine_no !== null && `wm ${o.machine_no}`.includes(term))
      );
    });
  }, [search, statusFilter, tracker.orders]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredOrders.length / ORDERS_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * ORDERS_PAGE_SIZE;
    return filteredOrders.slice(start, start + ORDERS_PAGE_SIZE);
  }, [filteredOrders, safePage]);

  const columns = useMemo<DataTableColumnDef<TrackedOrderRow_Serialize>[]>(
    () => [
      {
        accessorKey: "order_id",
        header: "Order #",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-[#111827]">
              #{row.original.order_id}
            </span>
            {row.original.rush && <Badge tone="danger">RUSH</Badge>}
          </div>
        ),
      },
      {
        accessorKey: "machine_no",
        header: "Machine",
        cell: ({ row }) =>
          row.original.machine_no ? `WM ${row.original.machine_no}` : "—",
      },
      {
        accessorKey: "customer_name",
        header: "Customer",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-[#111827]">
              {row.original.customer_name}
            </div>
            <div className="text-xs text-[#6B7280]">
              {row.original.customer_phone}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "service_name",
        header: "Service",
        cell: ({ row }) => (
          <div>
            <div>{row.original.service_name}</div>
            <div className="text-xs text-[#6B7280]">
              {DELIVERY_TYPE_LABELS[row.original.delivery_type]}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "total_centavos",
        header: "Total",
        cell: ({ row }) => (
          <span className="font-semibold">
            {formatPhp(row.original.total_centavos)}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={ORDER_STATUS_META[row.original.status].tone}>
            {ORDER_STATUS_META[row.original.status].label}
          </Badge>
        ),
      },
      {
        accessorKey: "last_updated_at",
        header: "Updated",
        cell: ({ row }) => (
          <span className="text-xs text-[#6B7280] whitespace-nowrap">
            {formatDateTime(row.original.last_updated_at)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedOrder(row.original)}
          >
            {permission.canEdit && row.original.allowed_next.length > 0
              ? "Manage"
              : "Timeline"}
          </Button>
        ),
      },
    ],
    [permission.canEdit],
  );

  const statCards: {
    key: TrackerCardKey;
    label: string;
    value: number;
    icon: typeof ClipboardList;
    accent: string;
    iconClass: string;
  }[] = [
    {
      key: "RECEIVED",
      label: "Received",
      value: counts.received,
      icon: ClipboardList,
      accent: "border-l-4 border-l-[#757575]",
      iconClass: "bg-[#eef2f6] text-[#475569]",
    },
    {
      key: "ONGOING",
      label: "On Going",
      value: counts.ongoing,
      icon: Droplets,
      accent: "border-l-4 border-l-[#3A7AFE]",
      iconClass: "bg-[#EFF6FF] text-[#2794d9]",
    },
    {
      key: "READY",
      label: "Ready for Pickup/Delivery",
      value: counts.ready,
      icon: PackageCheck,
      accent: "border-l-4 border-l-[#ff5a5a]",
      iconClass: "bg-[#ffd2d2] text-[#d92727]",
    },
    {
      key: "COMPLETED",
      label: "Completed (Recent 50)",
      value: counts.completed,
      icon: Check,
      accent: "border-l-4 border-l-[#32c384]",
      iconClass: "bg-[#dcfce7] text-[#166534]",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold text-[#111827]">
            Order Tracker
          </h1>
          <p className="m-0 text-sm text-[#6B7280]">
            Track laundry order progress, machine assignments, and status
            history.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void tracker.refresh()}
          disabled={tracker.loading}
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <StatCard
            key={card.key}
            label={card.label}
            value={card.value}
            icon={card.icon}
            accentClass={card.accent}
            iconClass={card.iconClass}
            active={activeCard === card.key}
            onClick={() => handleCardClick(card.key)}
          />
        ))}
      </div>

      {tracker.error && <Alert tone="error">{tracker.error}</Alert>}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Input
            placeholder="Search by order #, customer, phone, or WM..."
            className="w-80"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            className="w-52"
            value={statusFilter}
            onChange={(e) => {
              const next = e.target.value as TrackerFilter;
              setStatusFilter(next);
              setActiveCard(
                next === "RECEIVED" ||
                  next === "ONGOING" ||
                  next === "READY" ||
                  next === "COMPLETED"
                  ? next
                  : null,
              );
            }}
          >
            <option value="ALL">All Orders</option>
            <option value="ACTIVE">Active Only</option>
            <option value="RECEIVED">Received</option>
            <option value="ONGOING">On Going</option>
            <option value="READY">Ready for Pickup/Delivery</option>
            <option value="COMPLETED">Completed</option>
          </Select>
        </div>

        {tracker.loading ? (
          <Alert tone="info">Loading tracked orders...</Alert>
        ) : (
          <>
            <DataTable
              data={paginatedOrders}
              columns={columns}
              emptyMessage="No orders match the current filter."
            />
            <PaginationControls
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredOrders.length}
              onPageChange={setPage}
            />
          </>
        )}
      </Card>

      <OrderDetailModal
        order={selectedOrder}
        canEdit={permission.canEdit}
        onClose={() => setSelectedOrder(null)}
        onOrderUpdated={(updated) => setSelectedOrder(updated)}
        onUpdateStatus={tracker.updateStatus}
        onLoadHistory={tracker.loadHistory}
      />
    </div>
  );
}
