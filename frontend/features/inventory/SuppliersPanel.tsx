import { useMemo } from "react";
import type { SupplierRow_Serialize } from "@/bindings";
import {
  Badge,
  Button,
  DataTable,
  type DataTableColumnDef,
} from "@/components/ui";

interface SuppliersPanelProps {
  suppliers: SupplierRow_Serialize[];
  onEdit: (supplier: SupplierRow_Serialize) => void;
}

export function SuppliersPanel({ suppliers, onEdit }: SuppliersPanelProps) {
  const columns = useMemo<DataTableColumnDef<SupplierRow_Serialize>[]>(
    () => [
      { accessorKey: "name", header: "Supplier" },
      {
        accessorKey: "phone_number",
        header: "Phone",
        cell: ({ row }) => row.original.phone_number ?? "—",
      },
      {
        accessorKey: "email",
        header: "Email",
        cell: ({ row }) => row.original.email ?? "—",
      },
      {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={row.original.is_active ? "success" : "neutral"}>
            {row.original.is_active ? "Active" : "Inactive"}
          </Badge>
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
            onClick={() => onEdit(row.original)}
          >
            Edit
          </Button>
        ),
      },
    ],
    [onEdit],
  );

  return (
    <DataTable
      data={suppliers}
      columns={columns}
      emptyMessage="No suppliers yet. Add one to link products."
    />
  );
}
