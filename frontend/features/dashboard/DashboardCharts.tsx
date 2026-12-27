import type { RevenueGranularity, RevenuePoint } from "@/bindings";
import {
  BarSeriesChart,
  Card,
  Select,
  type ToggleOption,
} from "@/components/ui";
import { formatPhp } from "@/lib/format";

export const GRANULARITY_OPTIONS: ToggleOption<RevenueGranularity>[] = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "YEARLY", label: "Yearly" },
];

const GRANULARITY_SUBTITLE: Record<RevenueGranularity, string> = {
  DAILY: "Daily revenue over the last 30 days",
  WEEKLY: "Weekly revenue over the last 12 weeks",
  MONTHLY: "Monthly revenue over the last 12 months",
  YEARLY: "Yearly revenue over the last 5 years",
};

export function compactPeso(centavos: number): string {
  const pesos = centavos / 100;
  if (pesos >= 1000) {
    return `₱${(pesos / 1000).toFixed(pesos % 1000 === 0 ? 0 : 1)}k`;
  }
  return `₱${pesos.toFixed(0)}`;
}

interface DashboardChartsProps {
  granularity: RevenueGranularity;
  onGranularityChange: (g: RevenueGranularity) => void;
  revenueSeries: RevenuePoint[];
}

export function DashboardCharts({
  granularity,
  onGranularityChange,
  revenueSeries,
}: DashboardChartsProps) {
  const barData = revenueSeries.map((pt) => ({
    label: pt.label,
    value: pt.amount_centavos,
  }));

  return (
    <Card className="p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#111827] m-0">
            Revenue Overview
          </h2>
          <p className="text-xs text-[#6B7280] m-0 mt-0.5">
            {GRANULARITY_SUBTITLE[granularity]}
          </p>
        </div>
        <Select
          value={granularity}
          onChange={(e) =>
            onGranularityChange(e.target.value as RevenueGranularity)
          }
          className="w-36"
        >
          {GRANULARITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </div>

      <BarSeriesChart
        data={barData}
        height={290}
        color="#DB2777"
        valueLabel="Revenue"
        valueFormatter={(v) => formatPhp(v)}
        yTickFormatter={compactPeso}
        emptyMessage="No recorded transactions for this period yet."
      />
    </Card>
  );
}
