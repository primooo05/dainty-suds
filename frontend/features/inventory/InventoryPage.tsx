import {
  AlertTriangle,
  Boxes,
  Package,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import type {
  CategoryRow,
  ProductRow_Serialize,
  ProductStatus,
  ServiceRow_Serialize,
  SupplierRow_Serialize,
} from "@/bindings";
import { Alert, Button, Card, StatCard } from "@/components/ui";
import { cn } from "@/lib/utils";
import { AdjustStockModal } from "./AdjustStockModal";
import { CategoriesPanel } from "./CategoriesPanel";
import { CategoryFormModal } from "./CategoryFormModal";
import { MovementsModal } from "./MovementsModal";
import { ProductFormModal } from "./ProductFormModal";
import { type CategoryFilterValue, ProductsPanel } from "./ProductsPanel";
import { ServiceFormModal } from "./ServiceFormModal";
import { ServicesPanel } from "./ServicesPanel";
import { SupplierFormModal } from "./SupplierFormModal";
import { SuppliersPanel } from "./SuppliersPanel";
import { useInventory } from "./useInventory";

type InventoryTab = "PRODUCTS" | "CATEGORIES" | "SUPPLIERS" | "SERVICES";

type ModalState =
  | { kind: "none" }
  | { kind: "product-form"; editing: ProductRow_Serialize | null }
  | { kind: "category-form"; editing: CategoryRow | null }
  | { kind: "adjust-stock"; product: ProductRow_Serialize }
  | { kind: "movements"; product: ProductRow_Serialize }
  | { kind: "supplier-form"; editing: SupplierRow_Serialize | null }
  | { kind: "service-form"; service: ServiceRow_Serialize };

export function InventoryPage() {
  const inv = useInventory();
  const [tab, setTab] = useState<InventoryTab>("PRODUCTS");
  const [categoryFilter, setCategoryFilter] =
    useState<CategoryFilterValue>("ALL");
  const [statusFilter, setStatusFilter] = useState<ProductStatus | "ALL">(
    "ALL",
  );
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const closeModal = () => setModal({ kind: "none" });

  const totalUnits = useMemo(
    () => inv.summary.categories.reduce((sum, cat) => sum + cat.total_qty, 0),
    [inv.summary.categories],
  );
  const lowStockCount = useMemo(
    () => inv.products.filter((p) => p.status === "LOW_STOCK").length,
    [inv.products],
  );
  const outOfStockCount = useMemo(
    () => inv.products.filter((p) => p.status === "OUT_OF_STOCK").length,
    [inv.products],
  );

  const handleStatusCardClick = (status: ProductStatus | "ALL") => {
    setTab("PRODUCTS");
    if (status === "ALL") {
      setStatusFilter("ALL");
      setCategoryFilter("ALL");
      return;
    }
    setStatusFilter((prev) => (prev === status ? "ALL" : status));
  };

  const tabs: { key: InventoryTab; label: string }[] = [
    { key: "PRODUCTS", label: `Products (${inv.products.length})` },
    { key: "CATEGORIES", label: `Categories (${inv.categories.length})` },
    { key: "SUPPLIERS", label: `Suppliers (${inv.suppliers.length})` },
    { key: "SERVICES", label: `Services (${inv.services.length})` },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-[26px] font-bold text-[#111827]">Inventory</h1>
        <p className="m-0 text-sm text-[#6B7280]">
          Manage products, dynamic categories, stock levels, suppliers, and
          service pricing.
        </p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Products"
          value={inv.products.length}
          icon={Package}
          accentClass="border-l-4 border-l-[#3A7AFE]"
          iconClass="bg-[#EFF6FF] text-[#3B82F6]"
          active={
            tab === "PRODUCTS" &&
            statusFilter === "ALL" &&
            categoryFilter === "ALL"
          }
          onClick={() => handleStatusCardClick("ALL")}
        />
        <StatCard
          label="Total Units"
          value={totalUnits}
          icon={Boxes}
          accentClass="border-l-4 border-l-[#8556fd]"
          iconClass="bg-[#F5F3FF] text-[#8B5CF6]"
        />
        <StatCard
          label="Low Stock"
          value={lowStockCount}
          icon={AlertTriangle}
          accentClass="border-l-4 border-l-[#ff8e23]"
          iconClass="bg-[#fff4e5] text-[#ff8e23]"
          active={tab === "PRODUCTS" && statusFilter === "LOW_STOCK"}
          onClick={() => handleStatusCardClick("LOW_STOCK")}
        />
        <StatCard
          label="Out of Stock"
          value={outOfStockCount}
          icon={XCircle}
          accentClass="border-l-4 border-l-[#EF4444]"
          iconClass="bg-[#FEF2F2] text-[#EF4444]"
          active={tab === "PRODUCTS" && statusFilter === "OUT_OF_STOCK"}
          onClick={() => handleStatusCardClick("OUT_OF_STOCK")}
        />
      </div>

      {inv.lowStock.length > 0 && (
        <Alert tone="warning" title="Low Stock Alert">
          <strong>{inv.lowStock.length}</strong> stocked item(s) at or below
          reorder threshold:{" "}
          {inv.lowStock
            .map((p) => `${p.product_name} (${p.quantity})`)
            .join(", ")}
        </Alert>
      )}

      {inv.error && <Alert tone="error">{inv.error}</Alert>}

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6edf5] pb-3">
          <div className="flex flex-wrap gap-1.5" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={cn(
                  "appearance-none border-0 rounded-lg px-3.5 py-2 text-sm font-semibold cursor-pointer transition-colors",
                  tab === t.key
                    ? "bg-[#FCE7F3] text-[#DB2777]"
                    : "bg-transparent text-[#4B5563] hover:bg-[#f0f5fb]",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab !== "SERVICES" && (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void inv.refresh()}
                disabled={inv.loading}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Refresh
              </Button>
              {tab === "PRODUCTS" && (
                <Button
                  size="sm"
                  onClick={() =>
                    setModal({ kind: "product-form", editing: null })
                  }
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add Product
                </Button>
              )}
              {tab === "CATEGORIES" && (
                <Button
                  size="sm"
                  onClick={() =>
                    setModal({ kind: "category-form", editing: null })
                  }
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add Category
                </Button>
              )}
              {tab === "SUPPLIERS" && (
                <Button
                  size="sm"
                  onClick={() =>
                    setModal({ kind: "supplier-form", editing: null })
                  }
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add Supplier
                </Button>
              )}
            </div>
          )}
        </div>

        {inv.loading ? (
          <Alert tone="info">Loading inventory...</Alert>
        ) : tab === "PRODUCTS" ? (
          <ProductsPanel
            products={inv.products}
            categories={inv.categories}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            includeDiscontinued={inv.includeDiscontinued}
            onIncludeDiscontinuedChange={inv.setIncludeDiscontinued}
            onAdjustStock={(product) =>
              setModal({ kind: "adjust-stock", product })
            }
            onViewHistory={(product) =>
              setModal({ kind: "movements", product })
            }
            onEdit={(editing) => setModal({ kind: "product-form", editing })}
            onToggleDiscontinue={(product) =>
              void inv.toggleDiscontinue(product)
            }
          />
        ) : tab === "CATEGORIES" ? (
          <CategoriesPanel
            categories={inv.categories}
            onEdit={(editing) => setModal({ kind: "category-form", editing })}
          />
        ) : tab === "SUPPLIERS" ? (
          <SuppliersPanel
            suppliers={inv.suppliers}
            onEdit={(editing) => setModal({ kind: "supplier-form", editing })}
          />
        ) : (
          <ServicesPanel
            services={inv.services}
            onEdit={(service) => setModal({ kind: "service-form", service })}
          />
        )}
      </Card>

      <ProductFormModal
        open={modal.kind === "product-form"}
        editing={modal.kind === "product-form" ? modal.editing : null}
        categories={inv.categories}
        suppliers={inv.suppliers}
        onClose={closeModal}
        onCreate={inv.createProduct}
        onUpdate={inv.updateProduct}
      />
      <CategoryFormModal
        open={modal.kind === "category-form"}
        editing={modal.kind === "category-form" ? modal.editing : null}
        onClose={closeModal}
        onCreate={inv.createCategory}
        onUpdate={inv.updateCategory}
      />
      <AdjustStockModal
        product={modal.kind === "adjust-stock" ? modal.product : null}
        onClose={closeModal}
        onSubmit={inv.adjustStock}
      />
      <MovementsModal
        product={modal.kind === "movements" ? modal.product : null}
        onClose={closeModal}
      />
      <SupplierFormModal
        open={modal.kind === "supplier-form"}
        editing={modal.kind === "supplier-form" ? modal.editing : null}
        onClose={closeModal}
        onCreate={inv.createSupplier}
        onUpdate={inv.updateSupplier}
      />
      <ServiceFormModal
        service={modal.kind === "service-form" ? modal.service : null}
        onClose={closeModal}
        onSubmit={inv.updateService}
      />
    </div>
  );
}
