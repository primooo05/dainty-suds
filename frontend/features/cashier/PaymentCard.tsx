import type { ReactNode } from "react";
import type { PaymentType } from "@/bindings";
import { Card, Field, Input, SegmentedToggle } from "@/components/ui";

const PAYMENT_OPTIONS: { value: PaymentType; label: string }[] = [
  { value: "CASH", label: "Cash" },
  { value: "GCASH", label: "GCash" },
];

interface PaymentCardProps {
  paymentType: PaymentType;
  referenceNumber: string;
  receiptEmail: string;
  headerActions?: ReactNode;
  onPaymentChange: (next: PaymentType) => void;
  onReferenceChange: (val: string) => void;
  onReceiptEmailChange: (val: string) => void;
}

export function PaymentCard({
  paymentType,
  referenceNumber,
  receiptEmail,
  headerActions,
  onPaymentChange,
  onReferenceChange,
  onReceiptEmailChange,
}: PaymentCardProps) {
  return (
    <Card className="p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#111827] m-0">4. Payment</h2>
        {headerActions}
      </div>
      <SegmentedToggle
        options={PAYMENT_OPTIONS}
        value={paymentType}
        onChange={onPaymentChange}
        size="md"
        className="max-w-[280px]"
      />

      {paymentType === "GCASH" && (
        <div className="flex flex-col gap-2">
          <Field label="GCash Reference Number (13 digits) *">
            <Input
              required
              inputMode="numeric"
              maxLength={13}
              placeholder="0012345678901"
              value={referenceNumber}
              onChange={(e) =>
                onReferenceChange(
                  e.target.value.replace(/\D/g, "").slice(0, 13),
                )
              }
            />
          </Field>
          <p className="m-0 text-xs text-[#6B7280]">
            Proof-of-payment image upload is planned for Phase 5.
          </p>
        </div>
      )}

      <Field label="Receipt Email (optional override)">
        <Input
          type="email"
          placeholder="Uses customer email if blank"
          value={receiptEmail}
          onChange={(e) => onReceiptEmailChange(e.target.value)}
        />
      </Field>
    </Card>
  );
}
