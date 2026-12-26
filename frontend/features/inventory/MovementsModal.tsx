import { useEffect, useState } from "react";
import {
  commands,
  type InventoryMovementRow_Serialize,
  type ProductRow_Serialize,
} from "@/bindings";
import { Alert, Badge, Button, Modal, Table, Td, Th } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface MovementsModalProps {
  product: ProductRow_Serialize | null;
  onClose: () => void;
}

export function MovementsModal({ product, onClose }: MovementsModalProps) {
  const [movements, setMovements] = useState<InventoryMovementRow_Serialize[]>(
    [],
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    let active = true;
    setLoading(true);
    setError(null);
    void commands
      .listInventoryMovements(product.id, 100)
      .then((res) => {
        if (!active) return;
        if (res.status === "ok") setMovements(res.data);
        else setError(res.error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [product]);

  return (
    <Modal
      open={product !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      className="max-w-[680px]"
    >
      {product && (
        <div className="flex flex-col gap-3.5">
          <h3>Stock History — {product.product_name}</h3>
          {error && <Alert tone="error">{error}</Alert>}
          {loading ? (
            <Alert tone="info">Loading stock movements...</Alert>
          ) : (
            <div className="max-h-[360px] overflow-y-auto">
              <Table>
                <thead>
                  <tr>
                    <Th>Type</Th>
                    <Th>Delta</Th>
                    <Th>Old → New</Th>
                    <Th>By</Th>
                    <Th>Reason</Th>
                    <Th>When</Th>
                  </tr>
                </thead>
                <tbody>
                  {movements.length === 0 ? (
                    <tr>
                      <Td colSpan={6} className="text-center text-[#6B7280]">
                        No stock movements recorded yet.
                      </Td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id}>
                        <Td>
                          <Badge tone="info">{m.movement_type}</Badge>
                        </Td>
                        <Td
                          className={cn(
                            "font-bold",
                            m.delta_qty > 0
                              ? "text-[#166534]"
                              : "text-[#991b1b]",
                          )}
                        >
                          {m.delta_qty > 0 ? `+${m.delta_qty}` : m.delta_qty}
                        </Td>
                        <Td>
                          {m.old_quantity} → {m.new_quantity}
                        </Td>
                        <Td>{m.actor_name ?? "System"}</Td>
                        <Td>{m.reason ?? "—"}</Td>
                        <Td className="whitespace-nowrap">
                          {formatDateTime(m.created_at)}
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
