import { useMemo, useState } from "react";
import type {
  CategoryRow,
  ProductRow_Serialize,
  ProductStatus,
} from "@/bindings";
import {
  Badge,
  Button,
  DataTable,
  type DataTableColumnDef,
  Input,
  Select,
} from "@/components/ui";
import { formatPhp } from "@/lib/format";

export type CategoryFilterValue = "ALL" | "UNCATEGORIZED" | string;

function statusTone(
  status: ProductStatus,
): "success" | "rose" | "danger" | "neutral" {
  switch (status) {
    case "AVAILABLE":
      return "success";
    case "LOW_STOCK":
      return "rose";
    case "OUT_OF_STOCK":
      return "danger";
    case "DISCONTINUED":
      return "neutral";
  }
}

function statusLabel(status: ProductStatus): string {
  switch (status) {
    case "AVAILABLE":
      return "Available";
    case "LOW_STOCK":
      return "Low Stock";
    case "OUT_OF_STOCK":
      return "Out of Stock";
    case "DISCONTINUED":
      return "Discontinued";
  }
}

interface ProductsPanelProps {
  products: ProductRow_Serialize[];
  categories: CategoryRow[];
  categoryFilter: CategoryFilterValue;
  onCategoryFilterChange: (value: CategoryFilterValue) => void;
  includeDiscontinued: boolean;
  onIncludeDiscontinuedChange: (checked: boolean) => void;
  onAdjustStock: (product: ProductRow_Serialize) => void;
  onViewHistory: (product: ProductRow_Serialize) => void;
  onEdit: (product: ProductRow_Serialize) => void;
  onToggleDiscontinue: (product: ProductRow_Serialize) => void;
}

export function ProductsPanel({
  products,
  categories,
  categoryFilter,
  onCategoryFilterChange,
  includeDiscontinued,
  onIncludeDiscontinuedChange,
  onAdjustStock,
  onViewHistory,
  onEdit,
  onToggleDiscontinue,
}: ProductsPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProductStatus | "ALL">(
    "ALL",
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter === "UNCATEGORIZED" && p.category_id !== null) {
        return false;
      }
      if (
        categoryFilter !== "ALL" &&
        categoryFilter !== "UNCATEGORIZED" &&
        String(p.category_id) !== categoryFilter
      ) {
        return false;
      }
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!term) return true;
      return (
        p.product_name.toLowerCase().includes(term) ||
        (p.category_name?.toLowerCase().includes(term) ?? false) ||
        (p.supplier_name?.toLowerCase().includes(term) ?? false)
      );
    });
  }, [products, categoryFilter, search, statusFilter]);

  const columns = useMemo<DataTableColumnDef<ProductRow_Serialize>[]>(
    () => [
      {
        accessorKey: "product_name",
        header: "Item Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#111827]">
              {row.original.product_name}
            </span>
            {row.original.is_addon && <Badge tone="info">Addon</Badge>}
          </div>
        ),
      },
      {
        accessorKey: "category_name",
        header: "Category",
        cell: ({ row }) => row.original.category_name ?? "Uncategorized",
      },
      {
        accessorKey: "cost_centavos",
        header: "Cost",
        cell: ({ row }) => formatPhp(row.original.cost_centavos),
      },
      {
        accessorKey: "unit_price_centavos",
        header: "Sell Price",
        cell: ({ row }) => formatPhp(row.original.unit_price_centavos),
      },
      {
        accessorKey: "quantity",
        header: "Stock",
        cell: ({ row }) =>
          row.original.track_stock
            ? `${row.original.quantity} / ${row.original.reorder_threshold}`
            : "Non-stocked",
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge tone={statusTone(row.original.status)}>
            {statusLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex gap-1.5 flex-wrap">
              {p.track_stock && p.status !== "DISCONTINUED" && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onAdjustStock(p)}
                >
                  Adjust
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onViewHistory(p)}
              >
                History
              </Button>
              <Button variant="secondary" size="sm" onClick={() => onEdit(p)}>
                Edit
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onToggleDiscontinue(p)}
              >
                {p.status === "DISCONTINUED" ? "Restore" : "Discontinue"}
              </Button>
            </div>
          );
        },
      },
    ],
    [onAdjustStock, onEdit, onToggleDiscontinue, onViewHistory],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          placeholder="Search product, category, supplier..."
          className="w-60"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          className="w-44"
          value={categoryFilter}
          onChange={(e) => onCategoryFilterChange(e.target.value)}
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={String(cat.id)}>
              {cat.display_name}
              {cat.is_active ? "" : " (Inactive)"}
            </option>
          ))}
          <option value="UNCATEGORIZED">Uncategorized</option>
        </Select>
        <Select
          className="w-40"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as ProductStatus | "ALL")
          }
        >
          <option value="ALL">All Status</option>
          <option value="AVAILABLE">Available</option>
          <option value="LOW_STOCK">Low Stock</option>
          <option value="OUT_OF_STOCK">Out of Stock</option>
          <option value="DISCONTINUED">Discontinued</option>
        </Select>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-[#4B5563] cursor-pointer">
          <input
            type="checkbox"
            checked={includeDiscontinued}
            onChange={(e) => onIncludeDiscontinuedChange(e.target.checked)}
          />
          Show discontinued
        </label>
      </div>

      <DataTable
        data={filteredProducts}
        columns={columns}
        emptyMessage="No products match the current filter."
      />
    </div>
  );
}
