import { useCallback, useEffect, useState } from "react";
import {
  type AdjustStockRequest_Deserialize,
  type CategoryRow,
  type CreateCategoryRequest,
  type CreateProductRequest_Deserialize,
  type CreateSupplierRequest_Deserialize,
  commands,
  type InventorySummary,
  type LowStockProductRow_Serialize,
  type ProductRow_Serialize,
  type ServiceRow_Serialize,
  type SupplierRow_Serialize,
  type UpdateCategoryRequest,
  type UpdateProductRequest_Deserialize,
  type UpdateServiceRequest_Deserialize,
  type UpdateSupplierRequest_Deserialize,
} from "@/bindings";

import { useToast } from "@/components/ui";
import { domainEvents } from "@/lib/domainEvents";

const EMPTY_SUMMARY: InventorySummary = {
  categories: [],
  low_stock_count: 0,
};

function upsertById<T extends { id: number }>(list: T[], row: T): T[] {
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx === -1) return [...list, row];
  const next = list.slice();
  next[idx] = row;
  return next;
}

/** Data fetching and IPC mutations for Inventory, Categories, Suppliers, and Services. */
export function useInventory() {
  const toast = useToast();
  const [products, setProducts] = useState<ProductRow_Serialize[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [lowStock, setLowStock] = useState<LowStockProductRow_Serialize[]>([]);
  const [summary, setSummary] = useState<InventorySummary>(EMPTY_SUMMARY);
  const [suppliers, setSuppliers] = useState<SupplierRow_Serialize[]>([]);
  const [services, setServices] = useState<ServiceRow_Serialize[]>([]);
  const [includeDiscontinued, setIncludeDiscontinued] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setError(null);
      try {
        const [prodRes, catRes, lowRes, sumRes, supRes, svcRes] =
          await Promise.all([
            commands.listProducts(includeDiscontinued),
            commands.listCategories(true),
            commands.listLowStockProducts(),
            commands.getInventorySummary(),
            commands.listSuppliers(),
            commands.listServices(),
          ]);

        if (prodRes.status === "ok") setProducts(prodRes.data);
        else setError(prodRes.error.message);
        if (catRes.status === "ok") setCategories(catRes.data);
        if (lowRes.status === "ok") setLowStock(lowRes.data);
        if (sumRes.status === "ok") setSummary(sumRes.data);
        if (supRes.status === "ok") setSuppliers(supRes.data);
        if (svcRes.status === "ok") setServices(svcRes.data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load inventory.",
        );
      } finally {
        if (!opts?.silent) setLoading(false);
      }
    },
    [includeDiscontinued],
  );

  const refreshSummaryAndLowStock = useCallback(async () => {
    const [sumRes, lowRes] = await Promise.all([
      commands.getInventorySummary(),
      commands.listLowStockProducts(),
    ]);
    if (sumRes.status === "ok") setSummary(sumRes.data);
    if (lowRes.status === "ok") setLowStock(lowRes.data);
  }, []);

  const refreshSummary = useCallback(async () => {
    const sumRes = await commands.getInventorySummary();
    if (sumRes.status === "ok") setSummary(sumRes.data);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const patchProduct = useCallback(
    (product: ProductRow_Serialize) => {
      setProducts((prev) => {
        if (!includeDiscontinued && product.status === "DISCONTINUED") {
          return prev.filter((item) => item.id !== product.id);
        }
        return upsertById(prev, product);
      });
    },
    [includeDiscontinued],
  );

  const runMutation = useCallback(
    async <T>(
      op: () => Promise<
        | { status: "ok"; data: T }
        | { status: "error"; error: { message: string } }
      >,
      successMsg: (data: T) => string,
      onSuccess: (data: T) => void | Promise<void>,
    ): Promise<boolean> => {
      const res = await op();
      if (res.status === "ok") {
        toast.success("Success!", successMsg(res.data));
        domainEvents.emit("audit_logs");
        await onSuccess(res.data);
        return true;
      }
      toast.error("Action Failed", res.error.message);
      return false;
    },
    [toast],
  );

  const toggleDiscontinue = useCallback(
    async (product: ProductRow_Serialize) => {
      if (product.status !== "DISCONTINUED") {
        const confirmed = await toast.confirm({
          title: "Discontinue Product?",
          message: `"${product.product_name}" will be hidden from active inventory and blocked from stock adjustments. You can restore it later.`,
          tone: "warning",
          confirmLabel: "Yes",
          cancelLabel: "No",
        });
        if (!confirmed) return false;
      }
      return runMutation(
        () =>
          product.status === "DISCONTINUED"
            ? commands.restoreProduct(product.id)
            : commands.discontinueProduct(product.id),
        (p) =>
          p.status === "DISCONTINUED"
            ? `Discontinued "${p.product_name}".`
            : `Restored "${p.product_name}".`,
        async (p) => {
          patchProduct(p);
          await refreshSummaryAndLowStock();
        },
      );
    },
    [patchProduct, refreshSummaryAndLowStock, runMutation, toast],
  );

  const createCategory = useCallback(
    (req: CreateCategoryRequest) =>
      runMutation(
        () => commands.createCategory(req),
        (c) => `Created category "${c.display_name}".`,
        async (c) => {
          setCategories((prev) => upsertById(prev, c));
          await refreshSummary();
        },
      ),
    [refreshSummary, runMutation],
  );

  const updateCategory = useCallback(
    (req: UpdateCategoryRequest) =>
      runMutation(
        () => commands.updateCategory(req),
        (c) => `Updated category "${c.display_name}".`,
        async (c) => {
          setCategories((prev) => upsertById(prev, c));
          await refreshSummary();
        },
      ),
    [refreshSummary, runMutation],
  );

  const createProduct = useCallback(
    (req: CreateProductRequest_Deserialize) =>
      runMutation(
        () => commands.createProduct(req),
        (p) => `Added "${p.product_name}".`,
        async (p) => {
          patchProduct(p);
          await refreshSummaryAndLowStock();
        },
      ),
    [patchProduct, refreshSummaryAndLowStock, runMutation],
  );

  const updateProduct = useCallback(
    (req: UpdateProductRequest_Deserialize) =>
      runMutation(
        () => commands.updateProduct(req),
        (p) => `Updated "${p.product_name}".`,
        async (p) => {
          patchProduct(p);
          await refreshSummaryAndLowStock();
        },
      ),
    [patchProduct, refreshSummaryAndLowStock, runMutation],
  );

  const adjustStock = useCallback(
    (req: AdjustStockRequest_Deserialize) =>
      runMutation(
        () => commands.adjustStock(req),
        (p) => `Adjusted "${p.product_name}" stock to ${p.quantity}.`,
        async (p) => {
          patchProduct(p);
          await refreshSummaryAndLowStock();
        },
      ),
    [patchProduct, refreshSummaryAndLowStock, runMutation],
  );

  const createSupplier = useCallback(
    (req: CreateSupplierRequest_Deserialize) =>
      runMutation(
        () => commands.createSupplier(req),
        (s) => `Created supplier "${s.name}".`,
        (s) => setSuppliers((prev) => upsertById(prev, s)),
      ),
    [runMutation],
  );

  const updateSupplier = useCallback(
    (req: UpdateSupplierRequest_Deserialize) =>
      runMutation(
        () => commands.updateSupplier(req),
        (s) => `Updated supplier "${s.name}".`,
        (s) => setSuppliers((prev) => upsertById(prev, s)),
      ),
    [runMutation],
  );

  const updateService = useCallback(
    (req: UpdateServiceRequest_Deserialize) =>
      runMutation(
        () => commands.updateService(req),
        (s) => `Updated service "${s.display_name}".`,
        (s) => setServices((prev) => upsertById(prev, s)),
      ),
    [runMutation],
  );

  return {
    products,
    categories,
    lowStock,
    summary,
    suppliers,
    services,
    includeDiscontinued,
    setIncludeDiscontinued,
    loading,
    error,
    setError,
    refresh,
    createCategory,
    updateCategory,
    createProduct,
    updateProduct,
    adjustStock,
    toggleDiscontinue,
    createSupplier,
    updateSupplier,
    updateService,
  };
}
