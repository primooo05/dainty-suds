import { AlertTriangle, ArrowRight, Trophy } from "lucide-react";
import type { LowStockProductRow_Serialize, TopServiceRow } from "@/bindings";
import { Badge, Button, Card, ScrollArea } from "@/components/ui";
import { formatPhp } from "@/lib/format";

interface DashboardSidePanelsProps {
  topServices: TopServiceRow[];
  lowStockItems: LowStockProductRow_Serialize[];
  lowStockCount: number;
  onNavigateInventory: () => void;
}

export function DashboardSidePanels({
  topServices,
  lowStockItems,
  lowStockCount,
  onNavigateInventory,
}: DashboardSidePanelsProps) {
  const maxOrders = Math.max(
    1,
    ...topServices.map((service) => service.order_count),
  );

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#DB2777]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#111827] m-0">
            Top Service Ranking
          </h2>
        </div>

        {topServices.length === 0 ? (
          <p className="text-sm text-[#6B7280] m-0">No orders recorded yet.</p>
        ) : (
          <ul className="list-none p-0 m-0 flex flex-col gap-3.5">
            {topServices.map((service, idx) => {
              const widthPct = Math.round(
                (service.order_count / maxOrders) * 100,
              );
              return (
                <li key={service.service_id} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#111827] truncate">
                      #{idx + 1} {service.service_name}
                    </span>
                    <span className="text-[#6B7280] shrink-0">
                      {service.order_count}{" "}
                      {service.order_count === 1 ? "order" : "orders"}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#f1f5f9] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#DB2777] rounded-full transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#6B7280] font-medium">
                    {formatPhp(service.revenue_centavos)} revenue
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle
              className="w-4 h-4 text-[#d92727]"
              aria-hidden="true"
            />
            <h2 className="text-base font-bold text-[#111827] m-0">
              Low Stock Alert
            </h2>
          </div>
          <Badge tone={lowStockCount > 0 ? "danger" : "success"}>
            {lowStockCount}
          </Badge>
        </div>

        {lowStockItems.length === 0 ? (
          <p className="text-sm text-[#6B7280] m-0">
            All tracked supplies are above reorder thresholds.
          </p>
        ) : (
          <ScrollArea className="max-h-40">
            <ul className="list-none p-0 m-0 flex flex-col gap-2">
              {lowStockItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-[#f8fafc]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#111827] truncate">
                      {item.product_name}
                    </div>
                    <div className="text-[11px] text-[#6B7280]">
                      Threshold: {item.reorder_threshold}
                    </div>
                  </div>
                  <Badge tone={item.quantity === 0 ? "danger" : "rose"}>
                    {item.quantity} left
                  </Badge>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}

        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-center"
          onClick={onNavigateInventory}
        >
          Manage Inventory
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>
      </Card>
    </div>
  );
}
