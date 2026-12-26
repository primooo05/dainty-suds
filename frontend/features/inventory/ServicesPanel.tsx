import { useMemo } from "react";
import type { ServiceRow_Serialize } from "@/bindings";
import {
  Badge,
  Button,
  DataTable,
  type DataTableColumnDef,
} from "@/components/ui";
import { formatPhp } from "@/lib/format";

interface ServicesPanelProps {
  services: ServiceRow_Serialize[];
  onEdit: (service: ServiceRow_Serialize) => void;
}

export function ServicesPanel({ services, onEdit }: ServicesPanelProps) {
  const columns = useMemo<DataTableColumnDef<ServiceRow_Serialize>[]>(
    () => [
      { accessorKey: "code", header: "Code" },
      { accessorKey: "display_name", header: "Service" },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => row.original.description ?? "—",
      },
      {
        accessorKey: "unit_price_centavos",
        header: "Price",
        cell: ({ row }) => formatPhp(row.original.unit_price_centavos),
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
      data={services}
      columns={columns}
      emptyMessage="No services found."
    />
  );
}
