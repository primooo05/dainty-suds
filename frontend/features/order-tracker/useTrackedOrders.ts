import { useCallback, useEffect, useState } from "react";
import {
  commands,
  type OrderStatus,
  type TrackedOrderRow_Serialize,
  type TrackingHistoryRow_Serialize,
} from "@/bindings";
import { useToast } from "@/components/ui";
import { domainEvents } from "@/lib/domainEvents";
import { ORDER_STATUS_META } from "./orderStatus";

const COMPLETED_LIMIT = 50;

/** Data fetching and IPC mutations for Order Tracking. */
export function useTrackedOrders() {
  const toast = useToast();
  const [orders, setOrders] = useState<TrackedOrderRow_Serialize[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    setError(null);
    try {
      const res = await commands.listTrackedOrders(true, COMPLETED_LIMIT);
      if (res.status === "ok") setOrders(res.data);
      else setError(res.error.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load orders.");
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    return domainEvents.subscribe("orders", () => {
      void refresh({ silent: true });
    });
  }, [refresh]);

  const updateStatus = useCallback(
    async (
      orderId: number,
      nextStatus: OrderStatus,
      remarks: string,
    ): Promise<TrackedOrderRow_Serialize | null> => {
      if (
        nextStatus === "READY_FOR_PICKUP" ||
        nextStatus === "READY_FOR_DELIVERY"
      ) {
        const label = ORDER_STATUS_META[nextStatus].label;
        const confirmed = await toast.confirm({
          title: `Mark Order #${orderId} as ${label}?`,
          message:
            "This advances the order status and notifies the customer if configured.",
          confirmLabel: "Yes",
          cancelLabel: "No",
        });
        if (!confirmed) return null;
      }

      if (nextStatus === "COMPLETED") {
        const confirmed = await toast.confirm({
          title: `Complete Order #${orderId}?`,
          message:
            "Completed orders are final and cannot be moved back to an active status.",
          tone: "question",
          confirmLabel: "Yes",
          cancelLabel: "No",
        });
        if (!confirmed) return null;
      }

      const res = await commands.updateOrderStatus({
        order_id: orderId,
        next_status: nextStatus,
        remarks: remarks.trim() || null,
      });
      if (res.status === "ok") {
        toast.success(
          "Status Updated",
          `Order #${orderId} is now ${ORDER_STATUS_META[nextStatus].label}.`,
        );
        setOrders((prev) =>
          prev.map((o) => (o.order_id === res.data.order_id ? res.data : o)),
        );
        domainEvents.emitMany(["orders", "audit_logs", "sms_logs"]);
        return res.data;
      }
      toast.error("Update Failed", res.error.message);
      return null;
    },
    [toast],
  );

  const loadHistory = useCallback(
    async (
      orderId: number,
    ): Promise<
      | { ok: true; data: TrackingHistoryRow_Serialize[] }
      | { ok: false; message: string }
    > => {
      const res = await commands.getTrackingHistory(orderId);
      if (res.status === "ok") return { ok: true, data: res.data };
      return { ok: false, message: res.error.message };
    },
    [],
  );

  return {
    orders,
    loading,
    error,
    refresh,
    updateStatus,
    loadHistory,
  };
}
