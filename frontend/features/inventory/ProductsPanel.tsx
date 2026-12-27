import { MoreVertical } from "lucide-react";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  PaginationControls,
  Select,
} from "@/components/ui";
import { formatPhp } from "@/lib/format";

export type CategoryFilterValue = "ALL" | "UNCATEGORIZED" | string;

const PRODUCTS_PAGE_SIZE = 4;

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
  statusFilter: ProductStatus | "ALL";
  onStatusFilterChange: (value: ProductStatus | "ALL") => void;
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
  statusFilter,
  onStatusFilterChange,
  includeDiscontinued,
  onIncludeDiscontinuedChange,
  onAdjustStock,
  onViewHistory,
  onEdit,
  onToggleDiscontinue,
}: ProductsPanelProps) {
  const [search, setSearch] = useState("");
  const filterKey = `${categoryFilter}|${includeDiscontinued}|${search}|${statusFilter}`;
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const page = pageState.key === filterKey ? pageState.page : 1;
  const setPage = (nextPage: number) =>
    setPageState({ key: filterKey, page: nextPage });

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

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / PRODUCTS_PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * PRODUCTS_PAGE_SIZE;
    return filteredProducts.slice(start, start + PRODUCTS_PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const columns = useMemo<DataTableColumnDef<ProductRow_Serialize>[]>(
    () => [
      {
        accessorKey: "product_name",
        header: "Item Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-semibold text-[#111827]">
              {row.original.product_name}
            </span>
            {row.original.is_addon && (
              <Badge tone="info" className="whitespace-nowrap">
                Addon
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: "category_name",
        header: "Category",
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {row.original.category_name ?? "Uncategorized"}
          </span>
        ),
      },
      {
        accessorKey: "unit_price_centavos",
        header: "Price",
        cell: ({ row }) => (
          <div className="flex flex-col whitespace-nowrap">
            <span className="font-semibold text-[#111827]">
              {formatPhp(row.original.unit_price_centavos)}
            </span>
            <span className="text-xs text-[#6B7280]">
              Cost: {formatPhp(row.original.cost_centavos)}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "quantity",
        header: "Stock",
        cell: ({ row }) => (
          <span className="whitespace-nowrap">
            {row.original.track_stock
              ? `${row.original.quantity} / ${row.original.reorder_threshold}`
              : "Non-stocked"}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge
            tone={statusTone(row.original.status)}
            className="whitespace-nowrap"
          >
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
          const canAdjust = p.track_stock && p.status !== "DISCONTINUED";
          const isDiscontinued = p.status === "DISCONTINUED";
          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              {canAdjust ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onAdjustStock(p)}
                >
                  Adjust
                </Button>
              ) : (
                <Button variant="secondary" size="sm" onClick={() => onEdit(p)}>
                  Edit
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`More actions for ${p.product_name}`}
                    />
                  }
                >
                  <MoreVertical className="w-4 h-4" aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => onViewHistory(p)}>
                    History
                  </DropdownMenuItem>
                  {canAdjust && (
                    <DropdownMenuItem onClick={() => onEdit(p)}>
                      Edit
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant={isDiscontinued ? "default" : "destructive"}
                    onClick={() => onToggleDiscontinue(p)}
                  >
                    {isDiscontinued ? "Restore" : "Discontinue"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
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
          placeholder="Search products..."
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
            onStatusFilterChange(e.target.value as ProductStatus | "ALL")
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
        data={paginatedProducts}
        columns={columns}
        emptyMessage="No products match the current filter."
      />
      <PaginationControls
        page={safePage}
        totalPages={totalPages}
        totalItems={filteredProducts.length}
        onPageChange={setPage}
      />
    </div>
  );
}
