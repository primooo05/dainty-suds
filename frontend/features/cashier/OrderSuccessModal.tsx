import { CheckCircle2 } from "lucide-react";
import type { CreatedOrder } from "@/bindings";
import { Badge, Button, Modal } from "@/components/ui";
import { OrderReceiptActions } from "@/features/order-tracker/OrderReceiptActions";
import { formatDateTime } from "@/lib/format";
import { QuoteBreakdown } from "./QuoteBreakdown";

interface OrderSuccessModalProps {
  order: CreatedOrder | null;
  onClose: () => void;
  onViewTracker: () => void;
}

export function OrderSuccessModal({
  order,
  onClose,
  onViewTracker,
}: OrderSuccessModalProps) {
  return (
    <Modal
      open={order !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      className="max-w-[480px]"
    >
      {order && (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-[#E8F5E9] text-[#4CAF50] grid place-items-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="m-0">Order #{order.order_id} Created</h3>
              <p className="m-0 text-sm text-[#6B7280]">
                {formatDateTime(order.order_date)}
              </p>
            </div>
          </div>

          <div className="bg-[#f8fafc] border border-[#e6edf5] rounded-xl p-3.5 flex flex-col gap-2.5 text-sm">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#e6edf5]">
              <span className="text-[#6B7280]">Customer</span>
              <span className="font-semibold text-[#111827] flex items-center gap-1.5">
                {order.customer_name}
                {order.customer_created && <Badge tone="rose">New</Badge>}
              </span>
            </div>

            <QuoteBreakdown quote={order.quote} compact totalLabel="Total" />

            <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280] pt-1">
              <span>Loyalty Balance</span>
              <span>
                {order.new_loyalty_balance} pts
                {order.quote.loyalty_points_earned > 0
                  ? ` (+${order.quote.loyalty_points_earned} earned)`
                  : ""}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#6B7280]">
              <span>Tracking Status</span>
              <Badge tone="neutral">{order.status}</Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <OrderReceiptActions orderId={order.order_id} />
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  onClose();
                  onViewTracker();
                }}
              >
                View Order Tracker
              </Button>
              <Button onClick={onClose}>New Order</Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
