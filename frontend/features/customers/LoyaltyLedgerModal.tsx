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
  Table,
  Td,
  Th,
} from "@/components/ui";
import { formatDateTime } from "@/lib/format";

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
  const [deltaPoints, setDeltaPoints] = useState("10");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!customer) return;
    let active = true;
    setLoading(true);
    setLocalError(null);
    setDeltaPoints("10");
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

  const handleAdjust = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    setLocalError(null);
    const delta = Number.parseInt(deltaPoints, 10);
    if (Number.isNaN(delta) || delta === 0) {
      setLocalError("Points delta must be a non-zero integer.");
      return;
    }

    setSaving(true);
    try {
      const updated = await onAdjust({
        customer_id: customer.id,
        delta_points: delta,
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
              Loyalty Ledger — {customer.first_name} {customer.last_name}
            </h3>
            <p className="m-0 text-sm text-[#6B7280]">
              Current balance:{" "}
              <strong className="text-[#DB2777]">
                {customer.loyalty_points} pts
              </strong>
            </p>
          </div>

          {localError && <Alert tone="error">{localError}</Alert>}

          {canAdjust && (
            <form
              className="grid grid-cols-[120px_1fr_auto] gap-2.5 items-end bg-[#f8fafc] border border-[#e6edf5] rounded-xl p-3"
              onSubmit={(e) => void handleAdjust(e)}
            >
              <Field label="Delta (+/-)">
                <Input
                  type="number"
                  required
                  value={deltaPoints}
                  onChange={(e) => setDeltaPoints(e.target.value)}
                />
              </Field>
              <Field label="Reason / Notes">
                <Input
                  required
                  placeholder="e.g. Promo bonus, manual correction"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </Field>
              <Button type="submit" disabled={saving}>
                {saving ? "..." : "Apply"}
              </Button>
            </form>
          )}

          {loading ? (
            <Alert tone="info">Loading loyalty ledger...</Alert>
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
                        No loyalty transactions recorded yet.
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
