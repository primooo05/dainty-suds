import { Minus, Plus } from "lucide-react";
import type { ReactNode } from "react";
import type { AddonOption_Serialize } from "@/bindings";
import { Badge, Card } from "@/components/ui";
import { formatPhp } from "@/lib/format";
import { cn } from "@/lib/utils";

interface AddonGridCardProps {
  addons: AddonOption_Serialize[];
  addonQtys: Record<number, number>;
  maxAddonQty: number;
  headerActions?: ReactNode;
  onQuantityChange: (
    productId: number,
    nextQty: number,
    stockLimit: number | null,
  ) => void;
}

export function AddonGridCard({
  addons,
  addonQtys,
  maxAddonQty,
  headerActions,
  onQuantityChange,
}: AddonGridCardProps) {
  return (
    <Card className="p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#111827] m-0">3. Add-ons</h2>
        {headerActions}
      </div>
      {addons.length === 0 ? (
        <p className="m-0 text-sm text-[#6B7280]">
          No active add-ons configured in Inventory.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {addons.map((addon) => {
            const qty = addonQtys[addon.id] ?? 0;
            const outOfStock = addon.track_stock && addon.quantity <= 0;
            const stockLimit = addon.track_stock ? addon.quantity : null;
            const upper =
              stockLimit !== null
                ? Math.min(maxAddonQty, stockLimit)
                : maxAddonQty;
            return (
              <div
                key={addon.id}
                className={cn(
                  "rounded-xl border p-3 flex flex-col gap-2.5",
                  qty > 0
                    ? "border-[#DB2777] bg-[#fdf2f8]"
                    : "border-[#d9e2ef] bg-white",
                  outOfStock && "opacity-60",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#111827] truncate">
                      {addon.name}
                    </div>
                    <div className="text-xs font-bold text-[#DB2777]">
                      {formatPhp(addon.unit_price_centavos)}
                    </div>
                  </div>
                  {addon.track_stock ? (
                    <Badge
                      tone={
                        outOfStock
                          ? "danger"
                          : addon.quantity <= 5
                            ? "rose"
                            : "neutral"
                      }
                    >
                      {outOfStock ? "Out" : `${addon.quantity} left`}
                    </Badge>
                  ) : (
                    <Badge tone="info">Service</Badge>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-label={`Decrease ${addon.name}`}
                    disabled={qty <= 0}
                    onClick={() =>
                      onQuantityChange(addon.id, qty - 1, stockLimit)
                    }
                    className="w-8 h-8 rounded-lg border border-[#d9e2ef] bg-white grid place-items-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#FCE7F3]"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <span className="text-sm font-bold text-[#111827]">
                    {qty}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase ${addon.name}`}
                    disabled={outOfStock || qty >= upper}
                    onClick={() =>
                      onQuantityChange(addon.id, qty + 1, stockLimit)
                    }
                    className="w-8 h-8 rounded-lg border border-[#d9e2ef] bg-white grid place-items-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#FCE7F3]"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
