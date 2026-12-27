import type { OrderQuote } from "@/bindings";
import { Alert, Badge, Button, Card } from "@/components/ui";
import { QuoteBreakdown } from "./QuoteBreakdown";

interface OrderQuoteSummaryProps {
  quote: OrderQuote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  submitError: string | null;
  submitting: boolean;
  canSubmit: boolean;
  showSubmitButton?: boolean;
}

export function OrderQuoteSummary({
  quote,
  quoteLoading,
  quoteError,
  submitError,
  submitting,
  canSubmit,
  showSubmitButton = true,
}: OrderQuoteSummaryProps) {
  return (
    <Card className="p-5 flex flex-col gap-4 lg:sticky lg:top-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#111827] m-0">
          Order Summary
        </h2>
        {quoteLoading && <Badge tone="neutral">Calculating...</Badge>}
      </div>

      {quoteError && <Alert tone="error">{quoteError}</Alert>}

      {quote ? (
        <>
          <QuoteBreakdown quote={quote} showSubtotal totalLabel="Total Due" />
          <div className="bg-[#f8fafc] border border-[#e6edf5] rounded-lg px-3 py-2 text-xs text-[#4B5563]">
            {quote.loyalty_points_earned > 0
              ? `Will earn +${quote.loyalty_points_earned} loyalty point.`
              : "No loyalty point earned (free order or same service already availed today)."}
          </div>
        </>
      ) : (
        <p className="m-0 text-sm text-[#6B7280]">
          Select a service to preview server-calculated pricing.
        </p>
      )}

      {submitError && <Alert tone="error">{submitError}</Alert>}

      {showSubmitButton && (
        <Button type="submit" className="w-full" disabled={!canSubmit}>
          {submitting ? "Processing..." : "Complete Order"}
        </Button>
      )}
    </Card>
  );
}
