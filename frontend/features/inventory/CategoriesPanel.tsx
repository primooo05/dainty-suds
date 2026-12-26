import { useMemo } from "react";
import type { CategoryRow } from "@/bindings";
import {
  Badge,
  Button,
  DataTable,
  type DataTableColumnDef,
} from "@/components/ui";

interface CategoriesPanelProps {
  categories: CategoryRow[];
  onEdit: (category: CategoryRow) => void;
}

export function CategoriesPanel({ categories, onEdit }: CategoriesPanelProps) {
  const columns = useMemo<DataTableColumnDef<CategoryRow>[]>(
    () => [
      { accessorKey: "code", header: "Code" },
      { accessorKey: "display_name", header: "Category Name" },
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
      data={categories}
      columns={columns}
      emptyMessage="No categories found."
    />
  );
}
