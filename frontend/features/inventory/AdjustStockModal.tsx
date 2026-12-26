import { type FormEvent, useEffect, useState } from "react";
import type {
  AdjustStockRequest_Deserialize,
  MovementType,
  ProductRow_Serialize,
} from "@/bindings";
import { Alert, Button, Field, Input, Modal, Select } from "@/components/ui";

interface AdjustStockModalProps {
  product: ProductRow_Serialize | null;
  onClose: () => void;
  onSubmit: (req: AdjustStockRequest_Deserialize) => Promise<boolean>;
}

export function AdjustStockModal({
  product,
  onClose,
  onSubmit,
}: AdjustStockModalProps) {
  const [movementType, setMovementType] = useState<MovementType>("RESTOCK");
  const [deltaQty, setDeltaQty] = useState("1");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    setMovementType("RESTOCK");
    setDeltaQty("1");
    setReason("");
    setLocalError(null);
  }, [product]);

  const handleMovementTypeChange = (next: MovementType) => {
    setMovementType(next);
    const abs = deltaQty.replace("-", "") || "1";
    setDeltaQty(next === "SALE_DEDUCTION" ? `-${abs}` : abs);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setLocalError(null);
    const parsedDelta = Number.parseInt(deltaQty, 10);
    if (Number.isNaN(parsedDelta) || parsedDelta === 0) {
      setLocalError("Quantity delta must be a non-zero integer.");
      return;
    }

    setSaving(true);
    try {
      const ok = await onSubmit({
        product_id: product.id,
        movement_type: movementType,
        delta_qty: parsedDelta,
        reason: reason || null,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={product !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      {product && (
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <h3>Adjust Stock — {product.product_name}</h3>
          <p className="m-0 text-sm text-[#6B7280]">
            Current stock: <strong>{product.quantity}</strong>
          </p>
          {localError && <Alert tone="error">{localError}</Alert>}
          <Field label="Movement Type">
            <Select
              value={movementType}
              onChange={(e) =>
                handleMovementTypeChange(e.target.value as MovementType)
              }
            >
              <option value="RESTOCK">Restock (+)</option>
              <option value="RETURN">Return (+)</option>
              <option value="SALE_DEDUCTION">Sale Deduction (-)</option>
              <option value="ADJUSTMENT">Manual Adjustment (+/-)</option>
            </Select>
          </Field>
          <Field label="Quantity Delta (signed integer)">
            <Input
              type="number"
              required
              value={deltaQty}
              onChange={(e) => setDeltaQty(e.target.value)}
            />
          </Field>
          <Field label="Reason (optional)">
            <Input
              placeholder="e.g. Supplier delivery, damaged bottle"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2.5 mt-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Applying..." : "Apply Adjustment"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
