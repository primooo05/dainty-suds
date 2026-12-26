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

const EMPTY_SUMMARY: InventorySummary = {
  categories: [],
  low_stock_count: 0,
};

/** Data fetching and IPC mutations for Inventory, Categories, Suppliers, and Services. */
export function useInventory() {
  const [products, setProducts] = useState<ProductRow_Serialize[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [lowStock, setLowStock] = useState<LowStockProductRow_Serialize[]>([]);
  const [summary, setSummary] = useState<InventorySummary>(EMPTY_SUMMARY);
  const [suppliers, setSuppliers] = useState<SupplierRow_Serialize[]>([]);
  const [services, setServices] = useState<ServiceRow_Serialize[]>([]);
  const [includeDiscontinued, setIncludeDiscontinued] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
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
      setLoading(false);
    }
  }, [includeDiscontinued]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runMutation = async <T>(
    op: () => Promise<
      | { status: "ok"; data: T }
      | { status: "error"; error: { message: string } }
    >,
    successMsg: (data: T) => string,
  ): Promise<boolean> => {
    setError(null);
    setNotice(null);
    const res = await op();
    if (res.status === "ok") {
      setNotice(successMsg(res.data));
      await refresh();
      return true;
    }
    setError(res.error.message);
    return false;
  };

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
    notice,
    refresh,
    createCategory: (req: CreateCategoryRequest) =>
      runMutation(
        () => commands.createCategory(req),
        (c) => `Created category "${c.display_name}".`,
      ),
    updateCategory: (req: UpdateCategoryRequest) =>
      runMutation(
        () => commands.updateCategory(req),
        (c) => `Updated category "${c.display_name}".`,
      ),
    createProduct: (req: CreateProductRequest_Deserialize) =>
      runMutation(
        () => commands.createProduct(req),
        (p) => `Added "${p.product_name}".`,
      ),
    updateProduct: (req: UpdateProductRequest_Deserialize) =>
      runMutation(
        () => commands.updateProduct(req),
        (p) => `Updated "${p.product_name}".`,
      ),
    adjustStock: (req: AdjustStockRequest_Deserialize) =>
      runMutation(
        () => commands.adjustStock(req),
        (p) => `Adjusted "${p.product_name}" stock to ${p.quantity}.`,
      ),
    toggleDiscontinue: (product: ProductRow_Serialize) =>
      runMutation(
        () =>
          product.status === "DISCONTINUED"
            ? commands.restoreProduct(product.id)
            : commands.discontinueProduct(product.id),
        (p) =>
          p.status === "DISCONTINUED"
            ? `Discontinued "${p.product_name}".`
            : `Restored "${p.product_name}".`,
      ),
    createSupplier: (req: CreateSupplierRequest_Deserialize) =>
      runMutation(
        () => commands.createSupplier(req),
        (s) => `Created supplier "${s.name}".`,
      ),
    updateSupplier: (req: UpdateSupplierRequest_Deserialize) =>
      runMutation(
        () => commands.updateSupplier(req),
        (s) => `Updated supplier "${s.name}".`,
      ),
    updateService: (req: UpdateServiceRequest_Deserialize) =>
      runMutation(
        () => commands.updateService(req),
        (s) => `Updated service "${s.display_name}".`,
      ),
  };
}
