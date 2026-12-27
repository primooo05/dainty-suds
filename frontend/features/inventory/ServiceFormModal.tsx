import { type FormEvent, useEffect, useState } from "react";
import type {
  ServiceRow_Serialize,
  UpdateServiceRequest_Deserialize,
} from "@/bindings";
import { Alert, Button, Field, Input, Modal } from "@/components/ui";
import { centavosToInput, parsePhpToCentavos } from "@/lib/format";

function sanitizeDecimal(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const dot = cleaned.indexOf(".");
  if (dot === -1) return cleaned;
  const whole = cleaned.slice(0, dot);
  const frac = cleaned
    .slice(dot + 1)
    .replaceAll(".", "")
    .slice(0, 2);
  return `${whole}.${frac}`;
}

interface ServiceFormModalProps {
  service: ServiceRow_Serialize | null;
  onClose: () => void;
  onSubmit: (req: UpdateServiceRequest_Deserialize) => Promise<boolean>;
}

export function ServiceFormModal({
  service,
  onClose,
  onSubmit,
}: ServiceFormModalProps) {
  const [displayName, setDisplayName] = useState("");
  const [description, setDescription] = useState("");
  const [pricePhp, setPricePhp] = useState("0.00");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!service) return;
    setDisplayName(service.display_name);
    setDescription(service.description ?? "");
    setPricePhp(centavosToInput(service.unit_price_centavos));
    setIsActive(service.is_active);
    setLocalError(null);
  }, [service]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!service) return;
    setLocalError(null);
    const priceCentavos = parsePhpToCentavos(pricePhp);
    if (priceCentavos === null) {
      setLocalError("Service price must be a valid non-negative amount.");
      return;
    }

    setSaving(true);
    try {
      const ok = await onSubmit({
        id: service.id,
        display_name: displayName,
        description: description || null,
        unit_price_centavos: priceCentavos,
        is_active: isActive,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={service !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      {service && (
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => void handleSubmit(e)}
        >
          <h3>Edit Service — {service.code}</h3>
          {localError && <Alert tone="error">{localError}</Alert>}
          <Field label="Display Name">
            <Input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </Field>
          <Field label="Description">
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field label="Unit Price (PHP)">
            <Input
              type="text"
              inputMode="decimal"
              required
              placeholder="0.00"
              value={pricePhp}
              onChange={(e) => setPricePhp(sanitizeDecimal(e.target.value))}
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-[#30425c] cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active in Cashier POS
          </label>
          <div className="flex justify-end gap-2.5 mt-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Service"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
