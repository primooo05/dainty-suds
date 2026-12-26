import { Plus, RefreshCw, UserCheck, UserPlus, Users } from "lucide-react";
import { useMemo, useState } from "react";
import type {
  CustomerRow_Serialize,
  CustomerStatus,
  Session,
} from "@/bindings";
import {
  Alert,
  Badge,
  Button,
  Card,
  DataTable,
  type DataTableColumnDef,
  Input,
  Select,
} from "@/components/ui";
import { getModulePermission } from "@/features/auth/rbac";
import { cn } from "@/lib/utils";
import { CustomerFormModal } from "./CustomerFormModal";
import { LoyaltyLedgerModal } from "./LoyaltyLedgerModal";
import { useCustomers } from "./useCustomers";

interface CustomersPageProps {
  session: Session;
}

type ModalState =
  | { kind: "none" }
  | { kind: "form"; editing: CustomerRow_Serialize | null }
  | { kind: "loyalty"; customer: CustomerRow_Serialize };

export function CustomersPage({ session }: CustomersPageProps) {
  const crm = useCustomers();
  const permission = getModulePermission(session.role, "CUSTOMERS");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<CustomerStatus | "ALL">(
    "ALL",
  );
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const closeModal = () => setModal({ kind: "none" });

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    return crm.customers.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (!term) return true;
      const fullName =
        `${c.first_name} ${c.middle_name ?? ""} ${c.last_name}`.toLowerCase();
      return (
        String(c.id).includes(term) ||
        fullName.includes(term) ||
        c.phone_number.toLowerCase().includes(term) ||
        (c.email?.toLowerCase().includes(term) ?? false)
      );
    });
  }, [crm.customers, search, statusFilter]);

  const columns = useMemo<DataTableColumnDef<CustomerRow_Serialize>[]>(
    () => [
      { accessorKey: "id", header: "ID" },
      {
        id: "name",
        accessorFn: (c) => `${c.last_name}, ${c.first_name}`,
        header: "Customer",
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div>
              <div className="font-semibold text-[#111827]">
                {[c.first_name, c.middle_name, c.last_name]
                  .filter(Boolean)
                  .join(" ")}
              </div>
              {c.email && (
                <div className="text-xs text-[#6B7280]">{c.email}</div>
              )}
            </div>
          );
        },
      },
      { accessorKey: "phone_number", header: "Phone Number" },
      {
        accessorKey: "loyalty_points",
        header: "Loyalty Points",
        cell: ({ row }) => (
          <Badge tone="rose">{row.original.loyalty_points} pts</Badge>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={row.original.status === "ACTIVE" ? "success" : "danger"}>
            {row.original.status}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const c = row.original;
          return (
            <div className="flex gap-1.5 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setModal({ kind: "loyalty", customer: c })}
              >
                Loyalty
              </Button>
              {permission.canEdit && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setModal({ kind: "form", editing: c })}
                >
                  Edit
                </Button>
              )}
              {permission.canDelete && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void crm.toggleStatus(c)}
                >
                  {c.status === "ACTIVE" ? "Deactivate" : "Activate"}
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [crm.toggleStatus, permission.canDelete, permission.canEdit],
  );

  const statCards = [
    {
      label: "New This Month",
      value: crm.summary.new_this_month,
      icon: UserPlus,
      accent: "border-l-4 border-l-[#ff5a5a]",
      iconClass: "bg-[#ffd2d2] text-[#d92727]",
    },
    {
      label: "Total Customers",
      value: crm.summary.total_customers,
      icon: Users,
      accent: "border-l-4 border-l-[#3A7AFE]",
      iconClass: "bg-[#EFF6FF] text-[#2794d9]",
    },
    {
      label: "Active Customers",
      value: crm.summary.active_customers,
      icon: UserCheck,
      accent: "border-l-4 border-l-[#8556fd]",
      iconClass: "bg-[#ece6ff] text-[#a727d9]",
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold text-[#111827]">
            Customer Relationship Management
          </h1>
          <p className="m-0 text-sm text-[#6B7280]">
            Oversee customer profiles, status, and loyalty point balances.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void crm.refresh()}
            disabled={crm.loading}
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Refresh
          </Button>
          {permission.canEdit && (
            <Button onClick={() => setModal({ kind: "form", editing: null })}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              New Customer
            </Button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className={cn("p-4", card.accent)}>
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "w-11 h-11 rounded-full grid place-items-center shrink-0",
                    card.iconClass,
                  )}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs text-[#6B7280] font-semibold">
                    {card.label}
                  </div>
                  <div className="text-2xl font-bold text-[#111827]">
                    {card.value}
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {crm.error && <Alert tone="error">{crm.error}</Alert>}
      {crm.notice && <Alert tone="success">{crm.notice}</Alert>}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Input
            placeholder="Search by ID, name, phone, or email..."
            className="w-72"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            className="w-40"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as CustomerStatus | "ALL")
            }
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </div>

        {crm.loading ? (
          <Alert tone="info">Loading customers...</Alert>
        ) : (
          <DataTable
            data={filteredCustomers}
            columns={columns}
            emptyMessage="No customers found."
          />
        )}
      </Card>

      <CustomerFormModal
        open={modal.kind === "form"}
        editing={modal.kind === "form" ? modal.editing : null}
        onClose={closeModal}
        onCreate={crm.createCustomer}
        onUpdate={crm.updateCustomer}
      />
      <LoyaltyLedgerModal
        customer={modal.kind === "loyalty" ? modal.customer : null}
        canAdjust={permission.canDelete}
        onClose={closeModal}
        onCustomerUpdated={(customer) =>
          setModal({ kind: "loyalty", customer })
        }
        onAdjust={crm.adjustLoyaltyPoints}
      />
    </div>
  );
}
