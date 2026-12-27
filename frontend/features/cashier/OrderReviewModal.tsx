import type { CashierCatalog_Serialize, OrderQuote } from "@/bindings";
import { Alert, Badge, Button, Modal } from "@/components/ui";
import { QuoteBreakdown } from "./QuoteBreakdown";
import type { CustomerDraft } from "./useCashier";

interface OrderReviewModalProps {
  open: boolean;
  catalog: CashierCatalog_Serialize;
  customerDraft: CustomerDraft;
  isExistingCustomer: boolean;
  serviceId: number | null;
  machineNo: number | null;
  garmentType: string;
  weightKg: string;
  deliveryType: string;
  rush: boolean;
  paymentType: string;
  referenceNumber: string;
  receiptEmail: string;
  addonQtys: Record<number, number>;
  quote: OrderQuote | null;
  submitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function OrderReviewModal({
  open,
  catalog,
  customerDraft,
  isExistingCustomer,
  serviceId,
  machineNo,
  garmentType,
  weightKg,
  deliveryType,
  rush,
  paymentType,
  referenceNumber,
  receiptEmail,
  addonQtys,
  quote,
  submitting,
  submitError,
  onClose,
  onConfirm,
}: OrderReviewModalProps) {
  const serviceName =
    catalog.services.find((s) => s.id === serviceId)?.display_name ?? "—";
  const customerName = [
    customerDraft.first_name,
    customerDraft.middle_name,
    customerDraft.last_name,
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const selectedAddons = Object.entries(addonQtys)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => {
      const addon = catalog.addons.find((a) => a.id === Number(id));
      return { name: addon?.name ?? `Item #${id}`, qty };
    });

  return (
    <Modal
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && !submitting) onClose();
      }}
      className="max-w-[500px]"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="m-0 text-lg font-bold text-[#DB2777]">
            Confirm Order Summary
          </h3>
          <p className="m-0 text-sm text-[#6B7280]">
            Review details before creating this order.
          </p>
        </div>

        <div className="bg-[#f8fafc] border border-[#e6edf5] rounded-xl p-3.5 flex flex-col gap-2.5 text-sm">
          <div className="flex items-start justify-between gap-3 pb-2 border-b border-[#e6edf5]">
            <span className="text-[#6B7280]">Customer</span>
            <div className="text-right">
              <div className="font-semibold text-[#111827] flex items-center justify-end gap-1.5">
                <span>{customerName || "—"}</span>
                {!isExistingCustomer && <Badge tone="rose">New</Badge>}
              </div>
              <div className="text-xs text-[#6B7280]">
                {customerDraft.phone_number.trim() || "—"}
              </div>
            </div>
          </div>

          <div className="flex items-start justify-between gap-3">
            <span className="text-[#6B7280]">Service</span>
            <span className="font-semibold text-[#111827] flex items-center gap-1.5">
              {serviceName}
              {rush && <Badge tone="danger">RUSH</Badge>}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[#6B7280]">Machine & Load</span>
            <span className="font-medium text-[#111827]">
              {machineNo ? `WM ${machineNo}` : "—"} • {weightKg} kg
              {garmentType ? ` • ${garmentType}` : ""}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[#6B7280]">Fulfillment</span>
            <span className="font-medium text-[#111827]">
              {deliveryType === "DELIVERY" ? "Delivery" : "Pickup"}
            </span>
          </div>

          {selectedAddons.length > 0 && (
            <div className="flex items-start justify-between gap-3">
              <span className="text-[#6B7280]">Add-ons</span>
              <div className="text-right text-[#111827]">
                {selectedAddons.map((a) => (
                  <div key={a.name} className="text-xs font-medium">
                    {a.name} × {a.qty}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-start justify-between gap-3 pb-2 border-b border-[#e6edf5]">
            <span className="text-[#6B7280]">Payment</span>
            <div className="text-right">
              <div className="font-medium text-[#111827]">
                {paymentType === "GCASH" ? "GCash" : "Cash"}
              </div>
              {paymentType === "GCASH" && referenceNumber.trim() && (
                <div className="text-xs text-[#6B7280]">
                  Ref: {referenceNumber.trim()}
                </div>
              )}
              {receiptEmail.trim() && (
                <div className="text-xs text-[#6B7280]">
                  {receiptEmail.trim()}
                </div>
              )}
            </div>
          </div>

          {quote && (
            <>
              <QuoteBreakdown
                quote={quote}
                showSubtotal
                totalLabel="Total Due"
              />
              <div className="text-xs text-[#6B7280] pt-1">
                {quote.loyalty_points_earned > 0
                  ? `Will earn +${quote.loyalty_points_earned} loyalty point.`
                  : "No loyalty point earned for this order."}
              </div>
            </>
          )}
        </div>

        {submitError && <Alert tone="error">{submitError}</Alert>}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Back to Edit
          </Button>
          <Button disabled={submitting || !quote} onClick={onConfirm}>
            {submitting ? "Creating Order..." : "Confirm Order"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
