import { type FormEvent, useEffect, useState } from "react";
import type {
  CategoryRow,
  CreateProductRequest_Deserialize,
  ProductRow_Serialize,
  SupplierRow_Serialize,
  UpdateProductRequest_Deserialize,
} from "@/bindings";
import { Alert, Button, Field, Input, Modal, Select } from "@/components/ui";
import { centavosToInput, parsePhpToCentavos } from "@/lib/format";

interface ProductFormModalProps {
  open: boolean;
  editing: ProductRow_Serialize | null;
  categories: CategoryRow[];
  suppliers: SupplierRow_Serialize[];
  onClose: () => void;
  onCreate: (req: CreateProductRequest_Deserialize) => Promise<boolean>;
  onUpdate: (req: UpdateProductRequest_Deserialize) => Promise<boolean>;
}

export function ProductFormModal({
  open,
  editing,
  categories,
  suppliers,
  onClose,
  onCreate,
  onUpdate,
}: ProductFormModalProps) {
  const [productName, setProductName] = useState("");
  const [addonCode, setAddonCode] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [costPhp, setCostPhp] = useState("0.00");
  const [pricePhp, setPricePhp] = useState("0.00");
  const [quantity, setQuantity] = useState("0");
  const [threshold, setThreshold] = useState("10");
  const [trackStock, setTrackStock] = useState(true);
  const [isAddon, setIsAddon] = useState(false);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const selectableCategories = categories.filter(
    (c) => c.is_active || (editing && editing.category_id === c.id),
  );

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    if (editing) {
      setProductName(editing.product_name);
      setAddonCode(editing.addon_code ?? "");
      setCategoryId(editing.category_id ? String(editing.category_id) : "");
      setSupplierId(editing.supplier_id ? String(editing.supplier_id) : "");
      setCostPhp(centavosToInput(editing.cost_centavos));
      setPricePhp(centavosToInput(editing.unit_price_centavos));
      setQuantity(String(editing.quantity));
      setThreshold(String(editing.reorder_threshold));
      setTrackStock(editing.track_stock);
      setIsAddon(editing.is_addon);
    } else {
      setProductName("");
      setAddonCode("");
      setCategoryId("");
      setSupplierId("");
      setCostPhp("0.00");
      setPricePhp("0.00");
      setQuantity("0");
      setThreshold("10");
      setTrackStock(true);
      setIsAddon(false);
    }
  }, [open, editing]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const costCentavos = parsePhpToCentavos(costPhp);
    const unitPriceCentavos = parsePhpToCentavos(pricePhp);
    if (costCentavos === null || unitPriceCentavos === null) {
      setLocalError("Cost and price must be valid non-negative amounts.");
      return;
    }

    const parsedThreshold = Number.parseInt(threshold, 10);
    const parsedQty = Number.parseInt(quantity, 10);
    const parsedCategory = categoryId ? Number.parseInt(categoryId, 10) : null;
    const parsedSupplier = supplierId ? Number.parseInt(supplierId, 10) : null;

    setSaving(true);
    try {
      const ok = editing
        ? await onUpdate({
            id: editing.id,
            product_name: productName,
            addon_code: addonCode || null,
            category_id: parsedCategory,
            supplier_id: parsedSupplier,
            cost_centavos: costCentavos,
            unit_price_centavos: unitPriceCentavos,
            reorder_threshold: Number.isNaN(parsedThreshold)
              ? -1
              : parsedThreshold,
            track_stock: trackStock,
            is_addon: isAddon,
          })
        : await onCreate({
            product_name: productName,
            addon_code: addonCode || null,
            category_id: parsedCategory,
            supplier_id: parsedSupplier,
            cost_centavos: costCentavos,
            unit_price_centavos: unitPriceCentavos,
            quantity: Number.isNaN(parsedQty) ? -1 : parsedQty,
            reorder_threshold: Number.isNaN(parsedThreshold)
              ? -1
              : parsedThreshold,
            track_stock: trackStock,
            is_addon: isAddon,
          });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      className="max-w-[540px]"
    >
      <form
        className="flex flex-col gap-3.5"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <h3>{editing ? "Edit Product" : "Add Product"}</h3>
        {localError && <Alert tone="error">{localError}</Alert>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Product Name">
            <Input
              required
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
            />
          </Field>
          <Field label="Addon Code (optional)">
            <Input
              placeholder="e.g. EXTRA_BLEACH"
              value={addonCode}
              onChange={(e) => setAddonCode(e.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category">
            <Select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Uncategorized</option>
              {selectableCategories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.display_name}
                  {cat.is_active ? "" : " (Inactive)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Supplier">
            <Select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              <option value="">None</option>
              {suppliers.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cost (PHP)">
            <Input
              type="number"
              step="0.01"
              min="0"
              required
              value={costPhp}
              onChange={(e) => setCostPhp(e.target.value)}
            />
          </Field>
          <Field label="Selling Price (PHP)">
            <Input
              type="number"
              step="0.01"
              min="0"
              required
              value={pricePhp}
              onChange={(e) => setPricePhp(e.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {!editing && (
            <Field label="Initial Quantity">
              <Input
                type="number"
                min="0"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>
          )}
          <Field label="Reorder Threshold">
            <Input
              type="number"
              min="0"
              max="10000"
              required
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </Field>
        </div>
        <div className="flex gap-5 text-sm text-[#30425c]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={trackStock}
              onChange={(e) => setTrackStock(e.target.checked)}
            />
            Track stock
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isAddon}
              onChange={(e) => setIsAddon(e.target.checked)}
            />
            Available as POS addon
          </label>
        </div>
        <div className="flex justify-end gap-2.5 mt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Product"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
