import type { OrderQuote } from "@/bindings";
import { formatPhp } from "@/lib/format";
import { cn } from "@/lib/utils";

interface QuoteBreakdownProps {
  quote: OrderQuote;
  showSubtotal?: boolean;
  totalLabel?: string;
  compact?: boolean;
}

/** Shared server-computed `OrderQuote` display used by POS summary and receipt modal. */
export function QuoteBreakdown({
  quote,
  showSubtotal = false,
  totalLabel = "Total",
  compact = false,
}: QuoteBreakdownProps) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#374151] font-medium">{quote.service_name}</span>
        <span className="font-semibold text-[#111827]">
          {formatPhp(quote.service_price_centavos)}
        </span>
      </div>

      {quote.addon_lines.length > 0 && (
        <div className="border-t border-[#e6edf5] pt-2 flex flex-col gap-1.5">
          {quote.addon_lines.map((line) => (
            <div
              key={line.product_id}
              className="flex items-center justify-between gap-2 text-xs text-[#4B5563]"
            >
              <span>
                {line.name} × {line.quantity}
              </span>
              <span>{formatPhp(line.total_price_centavos)}</span>
            </div>
          ))}
        </div>
      )}

      {quote.rush_fee_centavos > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs text-[#4B5563]">
          <span>Rush Surcharge</span>
          <span>{formatPhp(quote.rush_fee_centavos)}</span>
        </div>
      )}

      {showSubtotal && (
        <div className="border-t border-[#e6edf5] pt-2 flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">Subtotal</span>
          <span className="font-semibold text-[#111827]">
            {formatPhp(quote.subtotal_centavos)}
          </span>
        </div>
      )}

      {quote.discount_centavos > 0 && (
        <div
          className={cn(
            "flex items-center justify-between gap-2 text-[#166534]",
            compact && "text-xs",
          )}
        >
          <span>Loyalty Discount ({quote.loyalty_points_used} pts)</span>
          <span className="font-semibold">
            -{formatPhp(quote.discount_centavos)}
          </span>
        </div>
      )}

      <div
        className={cn(
          "border-t border-[#d9e2ef] pt-2.5 flex items-center justify-between gap-2",
          !compact && "border-t-2 pt-3",
        )}
      >
        <span className="font-bold text-[#111827]">{totalLabel}</span>
        <span
          className={cn(
            "font-bold text-[#DB2777]",
            compact ? "text-lg" : "text-2xl",
          )}
        >
          {formatPhp(quote.total_centavos)}
        </span>
      </div>
    </div>
  );
}
