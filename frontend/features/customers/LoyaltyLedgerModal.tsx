import { type FormEvent, useEffect, useState } from "react";
import {
  type AdjustLoyaltyRequest,
  type CustomerRow_Serialize,
  commands,
  type LoyaltyLedgerRow_Serialize,
} from "@/bindings";
import {
  Alert,
  Button,
  Field,
  Input,
  Modal,
  SegmentedToggle,
  Table,
  Td,
  Th,
  type ToggleOption,
} from "@/components/ui";
import { formatDateTime } from "@/lib/format";

type AdjustMode = "ADD" | "DEDUCT";

const ADJUST_MODE_OPTIONS: ToggleOption<AdjustMode>[] = [
  { value: "ADD", label: "Add" },
  { value: "DEDUCT", label: "Deduct" },
];

function sanitizeInteger(raw: string): string {
  return raw.replace(/\D/g, "");
}

interface LoyaltyLedgerModalProps {
  customer: CustomerRow_Serialize | null;
  canAdjust: boolean;
  onClose: () => void;
  onCustomerUpdated: (updated: CustomerRow_Serialize) => void;
  onAdjust: (
    req: AdjustLoyaltyRequest,
  ) => Promise<CustomerRow_Serialize | null>;
}

export function LoyaltyLedgerModal({
  customer,
  canAdjust,
  onClose,
  onCustomerUpdated,
  onAdjust,
}: LoyaltyLedgerModalProps) {
  const [ledger, setLedger] = useState<LoyaltyLedgerRow_Serialize[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adjustMode, setAdjustMode] = useState<AdjustMode>("ADD");
  const [deltaPoints, setDeltaPoints] = useState("1");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!customer) return;
    let active = true;
    setLoading(true);
    setLocalError(null);
    setAdjustMode("ADD");
    setDeltaPoints("1");
    setNotes("");
    void commands
      .listLoyaltyLedger(customer.id, 100)
      .then((res) => {
        if (!active) return;
        if (res.status === "ok") setLedger(res.data);
        else setLocalError(res.error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customer]);

  const parsedPoints = Number.parseInt(deltaPoints, 10);
  const signedDelta =
    Number.isNaN(parsedPoints) || parsedPoints <= 0
      ? Number.NaN
      : adjustMode === "DEDUCT"
        ? -parsedPoints
        : parsedPoints;
  const projectedBalance =
    customer && !Number.isNaN(signedDelta)
      ? customer.loyalty_points + signedDelta
      : null;

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setLocalError(null);
    if (Number.isNaN(signedDelta)) {
      setLocalError("Enter a whole number greater than 0.");
      return;
    }

    setSaving(true);
    try {
      const updated = await onAdjust({
        customer_id: customer.id,
        delta_points: signedDelta,
        notes,
      });
      if (updated) {
        onCustomerUpdated(updated);
        setNotes("");
        const ledgerRes = await commands.listLoyaltyLedger(updated.id, 100);
        if (ledgerRes.status === "ok") setLedger(ledgerRes.data);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={customer !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      className="max-w-[640px]"
    >
      {customer && (
        <div className="flex flex-col gap-4">
          <div>
            <h3>
              Loyalty Points — {customer.first_name} {customer.last_name}
            </h3>
            <p className="m-0 text-sm text-[#6B7280]">
              Current balance:{" "}
              <strong className="text-[#DB2777]">
                {customer.loyalty_points} pts
              </strong>
              {projectedBalance !== null && (
                <>
                  {" → "}
                  <strong
                    className={
                      projectedBalance < 0 ? "text-[#DC2626]" : "text-[#111827]"
                    }
                  >
                    {projectedBalance} pts
                  </strong>
                </>
              )}
            </p>
          </div>

          {localError && <Alert tone="error">{localError}</Alert>}

          {canAdjust && (
            <form
              className="flex flex-col gap-3 bg-[#f8fafc] border border-[#e6edf5] rounded-xl p-3"
              onSubmit={(e) => void handleAdjust(e)}
            >
              <SegmentedToggle
                options={ADJUST_MODE_OPTIONS}
                value={adjustMode}
                onChange={setAdjustMode}
                size="sm"
                className="max-w-[200px]"
              />
              <div className="grid grid-cols-[120px_1fr_auto] gap-2.5 items-end">
                <Field label="Points">
                  <Input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="1"
                    value={deltaPoints}
                    onChange={(e) =>
                      setDeltaPoints(sanitizeInteger(e.target.value))
                    }
                  />
                </Field>
                <Field label="Reason">
                  <Input
                    required
                    placeholder={
                      adjustMode === "ADD"
                        ? "e.g. Promo bonus, goodwill credit"
                        : "e.g. Reversed duplicate points"
                    }
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </Field>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Adjustment"}
                </Button>
              </div>
            </form>
          )}

          {loading ? (
            <Alert tone="info">Loading point history...</Alert>
          ) : (
            <div className="max-h-[280px] overflow-y-auto">
              <Table>
                <thead>
                  <tr>
                    <Th>Earned</Th>
                    <Th>Used</Th>
                    <Th>Order</Th>
                    <Th>Notes</Th>
                    <Th>When</Th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.length === 0 ? (
                    <tr>
                      <Td colSpan={5} className="text-center text-[#6B7280]">
                        No loyalty point activity yet.
                      </Td>
                    </tr>
                  ) : (
                    ledger.map((entry) => (
                      <tr key={entry.id}>
                        <Td className="text-[#166534] font-semibold">
                          {entry.points_earned > 0
                            ? `+${entry.points_earned}`
                            : "—"}
                        </Td>
                        <Td className="text-[#991b1b] font-semibold">
                          {entry.points_used > 0
                            ? `-${entry.points_used}`
                            : "—"}
                        </Td>
                        <Td>{entry.order_id ? `#${entry.order_id}` : "—"}</Td>
                        <Td>{entry.notes ?? "—"}</Td>
                        <Td className="whitespace-nowrap">
                          {formatDateTime(entry.created_at)}
                        </Td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </div>
          )}

          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
