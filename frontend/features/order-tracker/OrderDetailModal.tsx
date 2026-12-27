import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type {
  OrderStatus,
  TrackedOrderRow_Serialize,
  TrackingHistoryRow_Serialize,
} from "@/bindings";
import { Alert, Badge, Button, Field, Input, Modal } from "@/components/ui";
import { formatDateTime, formatPhp } from "@/lib/format";
import { OrderReceiptActions } from "./OrderReceiptActions";
import { DELIVERY_TYPE_LABELS, ORDER_STATUS_META } from "./orderStatus";

interface OrderDetailModalProps {
  order: TrackedOrderRow_Serialize | null;
  canEdit: boolean;
  onClose: () => void;
  onOrderUpdated: (updated: TrackedOrderRow_Serialize) => void;
  onUpdateStatus: (
    orderId: number,
    nextStatus: OrderStatus,
    remarks: string,
  ) => Promise<TrackedOrderRow_Serialize | null>;
  onLoadHistory: (
    orderId: number,
  ) => Promise<
    | { ok: true; data: TrackingHistoryRow_Serialize[] }
    | { ok: false; message: string }
  >;
}

export function OrderDetailModal({
  order,
  canEdit,
  onClose,
  onOrderUpdated,
  onUpdateStatus,
  onLoadHistory,
}: OrderDetailModalProps) {
  const [history, setHistory] = useState<TrackingHistoryRow_Serialize[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState<OrderStatus | null>(null);

  useEffect(() => {
    if (!order) {
      setHistory([]);
      return;
    }
    let active = true;
    setLoadingHistory(true);
    setHistoryError(null);
    setRemarks("");
    void onLoadHistory(order.order_id)
      .then((res) => {
        if (!active) return;
        if (res.ok) setHistory(res.data);
        else setHistoryError(res.message);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [order, onLoadHistory]);

  const handleTransition = async (nextStatus: OrderStatus) => {
    if (!order) return;
    setSubmitting(nextStatus);
    try {
      const updated = await onUpdateStatus(order.order_id, nextStatus, remarks);
      if (updated) {
        setRemarks("");
        onOrderUpdated(updated);
      }
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <Modal
      open={order !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      className="max-w-[600px]"
    >
      {order && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3>Order #{order.order_id}</h3>
                {order.rush && <Badge tone="danger">RUSH</Badge>}
              </div>
              <p className="m-0 text-sm text-[#6B7280]">
                {order.customer_name} • {order.customer_phone}
              </p>
            </div>
            <Badge tone={ORDER_STATUS_META[order.status].tone}>
              {ORDER_STATUS_META[order.status].label}
            </Badge>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#f8fafc] border border-[#e6edf5] rounded-xl p-3 text-sm">
            <div>
              <div className="text-xs text-[#6B7280]">Service</div>
              <div className="font-semibold text-[#111827]">
                {order.service_name}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">Machine</div>
              <div className="font-semibold text-[#111827]">
                {order.machine_no ? `WM ${order.machine_no}` : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">Fulfillment</div>
              <div className="font-semibold text-[#111827]">
                {DELIVERY_TYPE_LABELS[order.delivery_type]}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6B7280]">Total</div>
              <div className="font-semibold text-[#111827]">
                {formatPhp(order.total_centavos)}
              </div>
            </div>
          </div>

          {canEdit && order.allowed_next.length > 0 && (
            <div className="flex flex-col gap-3 border border-[#e6edf5] rounded-xl p-3.5">
              <Field label="Remarks (optional)">
                <Input
                  placeholder="e.g. Loaded in WM 2, awaiting pickup..."
                  disabled={submitting !== null}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </Field>
              <div className="flex flex-wrap justify-end gap-2">
                {order.allowed_next.map((nextStatus) => (
                  <Button
                    key={nextStatus}
                    disabled={submitting !== null}
                    onClick={() => void handleTransition(nextStatus)}
                  >
                    {submitting === nextStatus && (
                      <Loader2
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    {submitting === nextStatus
                      ? "Updating..."
                      : ORDER_STATUS_META[nextStatus].actionLabel}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#111827] m-0">
                Tracking Timeline
              </h4>
              {loadingHistory && history.length > 0 && (
                <Badge tone="neutral">Refreshing...</Badge>
              )}
            </div>
            {historyError && <Alert tone="error">{historyError}</Alert>}
            {loadingHistory && history.length === 0 ? (
              <Alert tone="info">Loading timeline...</Alert>
            ) : (
              <ol className="m-0 p-0 list-none flex flex-col gap-2 max-h-[240px] overflow-y-auto">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start justify-between gap-3 bg-[#f8fafc] border border-[#e6edf5] rounded-lg px-3 py-2 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge tone={ORDER_STATUS_META[entry.status].tone}>
                          {ORDER_STATUS_META[entry.status].label}
                        </Badge>
                        {entry.changed_by_name && (
                          <span className="text-xs text-[#6B7280]">
                            by {entry.changed_by_name}
                          </span>
                        )}
                      </div>
                      {entry.remarks && (
                        <p className="m-0 mt-1 text-xs text-[#374151]">
                          {entry.remarks}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-[#6B7280] whitespace-nowrap shrink-0">
                      {formatDateTime(entry.changed_at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <OrderReceiptActions
              orderId={order.order_id}
              customerPhone={order.customer_phone}
              customerName={order.customer_name}
              canSendSms={canEdit}
            />
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
