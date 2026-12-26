import type { DeliveryType, OrderStatus } from "@/bindings";
import type { BadgeTone } from "@/components/ui/Badge";

export interface StatusMeta {
  label: string;
  actionLabel: string;
  tone: BadgeTone;
}

/** UI-only display metadata for `OrderStatus`. Transition rules live strictly in Rust. */
export const ORDER_STATUS_META: Record<OrderStatus, StatusMeta> = {
  RECEIVED: {
    label: "Received",
    actionLabel: "Mark Received",
    tone: "neutral",
  },
  ONGOING: {
    label: "On Going",
    actionLabel: "Start Wash (On Going)",
    tone: "info",
  },
  READY_FOR_PICKUP: {
    label: "Ready for Pickup",
    actionLabel: "Ready for Pickup",
    tone: "rose",
  },
  READY_FOR_DELIVERY: {
    label: "Ready for Delivery",
    actionLabel: "Ready for Delivery",
    tone: "rose",
  },
  COMPLETED: {
    label: "Completed",
    actionLabel: "Mark Completed",
    tone: "success",
  },
};

export const DELIVERY_TYPE_LABELS: Record<DeliveryType, string> = {
  PICKUP: "Pickup",
  DELIVERY: "Delivery",
};
