import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type {
  ForecastResult,
  ForecastTarget,
  RevenueGranularity,
  RevenuePoint,
} from "@/bindings";
import {
  Alert,
  Badge,
  BarSeriesChart,
  Card,
  LineSeriesChart,
  SegmentedToggle,
  type ToggleOption,
} from "@/components/ui";
import { formatPhp } from "@/lib/format";

const GRANULARITY_OPTIONS: ToggleOption<RevenueGranularity>[] = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "YEARLY", label: "Yearly" },
];

const FORECAST_TARGET_OPTIONS: ToggleOption<ForecastTarget>[] = [
  { value: "REVENUE", label: "Revenue" },
  { value: "CUSTOMERS", label: "Customers" },
];

const GRANULARITY_SUBTITLE: Record<RevenueGranularity, string> = {
  DAILY: "Daily revenue over the last 30 days",
  WEEKLY: "Weekly revenue over the last 12 weeks",
  MONTHLY: "Monthly revenue over the last 12 months",
  YEARLY: "Yearly revenue over the last 5 years",
};

function compactPeso(centavos: number): string {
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
  forecastTarget: ForecastTarget;
  onForecastTargetChange: (t: ForecastTarget) => void;
  forecast: ForecastResult | null;
  forecastLoading: boolean;
}

export function DashboardCharts({
  granularity,
  onGranularityChange,
  revenueSeries,
  forecastTarget,
  onForecastTargetChange,
  forecast,
  forecastLoading,
}: DashboardChartsProps) {
  const barData = revenueSeries.map((pt) => ({
    label: pt.label,
    value: pt.amount_centavos,
  }));

  const isRevenueForecast = forecastTarget === "REVENUE";
  const forecastData = (forecast?.points ?? []).map((pt) => ({
    label: pt.label,
    value: pt.predicted_value ?? 0,
  }));

  const trendBadge = (() => {
    if (!forecast?.has_sufficient_data) return null;
    const slope = forecast.slope ?? 0;
    if (slope > 0) {
      return (
        <Badge tone="success" className="inline-flex items-center gap-1">
          <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
          Upward trend
        </Badge>
      );
    }
    if (slope < 0) {
      return (
        <Badge tone="danger" className="inline-flex items-center gap-1">
          <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
          Downward trend
        </Badge>
      );
    }
    return (
      <Badge tone="info" className="inline-flex items-center gap-1">
        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        Steady
      </Badge>
    );
  })();

  const formatForecastValue = (val: number) =>
    isRevenueForecast ? formatPhp(Math.round(val)) : val.toFixed(1);

  return (
    <div className="flex flex-col gap-5">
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
          <SegmentedToggle
            options={GRANULARITY_OPTIONS}
            value={granularity}
            onChange={onGranularityChange}
            className="w-full sm:w-80"
          />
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

      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-bold text-[#111827] m-0">
                Trend Forecast
              </h2>
              {trendBadge}
            </div>
            <p className="text-xs text-[#6B7280] m-0 mt-0.5">
              Offline linear regression estimate based on{" "}
              {forecast?.historical_points ?? 0} historical{" "}
              {granularity.toLowerCase()} bucket(s)
            </p>
          </div>
          <SegmentedToggle
            options={FORECAST_TARGET_OPTIONS}
            value={forecastTarget}
            onChange={onForecastTargetChange}
            className="w-48"
          />
        </div>

        {forecastLoading ? (
          <Alert tone="info">Calculating trend forecast...</Alert>
        ) : !forecast?.has_sufficient_data ? (
          <Alert tone="info">
            At least 2 historical {granularity.toLowerCase()} data points are
            needed to generate a forecast.
          </Alert>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#f8fafc] border border-[#E5E7EB]">
              <div>
                <div className="text-xs font-semibold text-[#6B7280]">
                  Next Projected{" "}
                  {isRevenueForecast ? "Revenue" : "New Customers"}
                </div>
                <div className="text-xl font-bold text-[#111827]">
                  {formatForecastValue(forecast.next_value ?? 0)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold text-[#6B7280]">
                  Slope per Bucket
                </div>
                <div className="text-sm font-bold text-[#374151]">
                  {(forecast.slope ?? 0) >= 0 ? "+" : ""}
                  {formatForecastValue(forecast.slope ?? 0)}
                </div>
              </div>
            </div>

            <LineSeriesChart
              data={forecastData}
              height={190}
              color={isRevenueForecast ? "#3A7AFE" : "#10B981"}
              valueLabel={
                isRevenueForecast ? "Projected Revenue" : "Projected Customers"
              }
              valueFormatter={formatForecastValue}
              yTickFormatter={
                isRevenueForecast ? compactPeso : (v) => v.toFixed(0)
              }
            />
          </div>
        )}
      </Card>
    </div>
  );
}
