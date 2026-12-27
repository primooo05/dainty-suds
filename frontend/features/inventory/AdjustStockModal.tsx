import { type FormEvent, useEffect, useState } from "react";
import type {
  AdjustStockRequest_Deserialize,
  MovementType,
  ProductRow_Serialize,
} from "@/bindings";
import { Alert, Button, Field, Input, Modal, Select } from "@/components/ui";

function sanitizeInteger(raw: string): string {
  return raw.replace(/\D/g, "");
}

function sanitizeSignedInteger(raw: string): string {
  const isNegative = raw.startsWith("-");
  const digits = sanitizeInteger(raw);
  return isNegative ? `-${digits}` : digits;
}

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

  const isSignedAdjustment = movementType === "ADJUSTMENT";
  const showReason = movementType !== "RESTOCK";

  const handleMovementTypeChange = (next: MovementType) => {
    setMovementType(next);
    const cleaned = deltaQty.replace("-", "").trim();
    const abs = cleaned && cleaned !== "0" ? cleaned : "1";
    setDeltaQty(next === "ADJUSTMENT" ? deltaQty || "1" : abs);
  };

  const computeSignedDelta = (): number => {
    const parsed = Number.parseInt(deltaQty, 10);
    if (Number.isNaN(parsed) || parsed === 0) return Number.NaN;
    if (movementType === "RESTOCK" || movementType === "RETURN") {
      return Math.abs(parsed);
    }
    return parsed;
  };

  const quantityLabel = (() => {
    switch (movementType) {
      case "RESTOCK":
        return "Quantity to add";
      case "RETURN":
        return "Quantity returned (adds to stock)";
      case "ADJUSTMENT":
        return "Adjustment (+ to add, - to deduct)";
      default:
        return "Quantity";
    }
  })();

  const signedDelta = computeSignedDelta();
  const hasValidDelta = !Number.isNaN(signedDelta);
  const projectedStock =
    product && hasValidDelta ? product.quantity + signedDelta : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!product) return;
    setLocalError(null);
    if (!hasValidDelta) {
      setLocalError(
        isSignedAdjustment
          ? "Adjustment must be a non-zero whole number."
          : "Quantity must be a positive whole number.",
      );
      return;
    }

    setSaving(true);
    try {
      const ok = await onSubmit({
        product_id: product.id,
        movement_type: movementType,
        delta_qty: signedDelta,
        reason: showReason ? reason || null : null,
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
            {projectedStock !== null && (
              <>
                {" → "}
                <strong
                  className={
                    projectedStock < 0 ? "text-[#DC2626]" : "text-[#111827]"
                  }
                >
                  {projectedStock}
                </strong>
              </>
            )}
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
              <option value="ADJUSTMENT">Manual Adjustment (+/-)</option>
            </Select>
          </Field>
          <Field label={quantityLabel}>
            <Input
              type="text"
              inputMode={isSignedAdjustment ? "text" : "numeric"}
              required
              placeholder={isSignedAdjustment ? "e.g. -2 or 5" : "1"}
              value={deltaQty}
              onChange={(e) =>
                setDeltaQty(
                  isSignedAdjustment
                    ? sanitizeSignedInteger(e.target.value)
                    : sanitizeInteger(e.target.value),
                )
              }
            />
          </Field>
          {showReason && (
            <Field label="Reason (optional)">
              <Input
                placeholder={
                  movementType === "RETURN"
                    ? "e.g. Unopened item returned by customer"
                    : "e.g. Damaged bottle, recount mismatch"
                }
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
          )}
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
