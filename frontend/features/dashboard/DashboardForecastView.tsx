import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import type {
  ForecastResult,
  ForecastTarget,
  RevenueGranularity,
} from "@/bindings";
import {
  Alert,
  Badge,
  Card,
  LineSeriesChart,
  SegmentedToggle,
  Select,
  Table,
  Td,
  Th,
  type ToggleOption,
} from "@/components/ui";
import { formatPhp } from "@/lib/format";
import { compactPeso, GRANULARITY_OPTIONS } from "./DashboardCharts";

const FORECAST_TARGET_OPTIONS: ToggleOption<ForecastTarget>[] = [
  { value: "REVENUE", label: "Revenue" },
  { value: "CUSTOMERS", label: "Customers" },
];

interface DashboardForecastViewProps {
  granularity: RevenueGranularity;
  onGranularityChange: (g: RevenueGranularity) => void;
  forecastTarget: ForecastTarget;
  onForecastTargetChange: (t: ForecastTarget) => void;
  forecast: ForecastResult | null;
  forecastLoading: boolean;
}

export function DashboardForecastView({
  granularity,
  onGranularityChange,
  forecastTarget,
  onForecastTargetChange,
  forecast,
  forecastLoading,
}: DashboardForecastViewProps) {
  const isRevenue = forecastTarget === "REVENUE";
  const formatValue = (val: number) =>
    isRevenue ? formatPhp(Math.round(val)) : val.toFixed(1);

  const forecastData = (forecast?.points ?? []).map((pt) => ({
    label: pt.label,
    value: pt.predicted_value ?? 0,
  }));

  const slope = forecast?.slope ?? 0;
  const trendBadge = (() => {
    if (!forecast?.has_sufficient_data) return null;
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

  return (
    <div className="flex flex-col gap-5">
      <Card className="p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-[#111827] m-0">
                Trend Forecast
              </h2>
              {trendBadge}
            </div>
            <p className="text-xs text-[#6B7280] m-0 mt-0.5">
              Estimated from your past {forecast?.historical_points ?? 0}{" "}
              {granularity.toLowerCase()} period(s)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedToggle
              options={FORECAST_TARGET_OPTIONS}
              value={forecastTarget}
              onChange={onForecastTargetChange}
              className="w-48"
            />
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
        </div>

        {forecastLoading && !forecast ? (
          <Alert tone="info">Calculating trend forecast...</Alert>
        ) : !forecast?.has_sufficient_data ? (
          <Alert tone="info">
            At least 2 historical {granularity.toLowerCase()} data points are
            needed to generate a forecast.
          </Alert>
        ) : (
          <div
            className={forecastLoading ? "opacity-60 transition-opacity" : ""}
          >
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="px-4 py-3 rounded-xl bg-[#f8fafc] border border-[#E5E7EB]">
                  <div className="text-xs font-semibold text-[#6B7280]">
                    Next Projected {isRevenue ? "Revenue" : "New Customers"}
                  </div>
                  <div className="text-xl font-bold text-[#111827] mt-0.5">
                    {formatValue(forecast.next_value ?? 0)}
                  </div>
                </div>
                <div className="px-4 py-3 rounded-xl bg-[#f8fafc] border border-[#E5E7EB]">
                  <div className="text-xs font-semibold text-[#6B7280]">
                    Change per {granularity.toLowerCase()} period
                  </div>
                  <div className="text-xl font-bold text-[#374151] mt-0.5">
                    {slope >= 0 ? "+" : ""}
                    {formatValue(slope)}
                  </div>
                </div>
                <div className="px-4 py-3 rounded-xl bg-[#f8fafc] border border-[#E5E7EB]">
                  <div className="text-xs font-semibold text-[#6B7280]">
                    Past Periods Used
                  </div>
                  <div className="text-xl font-bold text-[#111827] mt-0.5">
                    {forecast.historical_points}
                  </div>
                </div>
              </div>

              <LineSeriesChart
                data={forecastData}
                height={320}
                color={isRevenue ? "#3A7AFE" : "#10B981"}
                valueLabel={
                  isRevenue ? "Projected Revenue" : "Projected Customers"
                }
                valueFormatter={formatValue}
                yTickFormatter={isRevenue ? compactPeso : (v) => v.toFixed(0)}
              />
            </div>
          </div>
        )}
      </Card>

      {forecast?.has_sufficient_data && forecast.points.length > 0 && (
        <Card className="p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#111827] m-0">
              Projected Breakdown
            </h3>
            {forecastLoading && (
              <span className="text-xs text-[#6B7280]">Refreshing...</span>
            )}
          </div>
          <Table>
            <thead>
              <tr>
                <Th>Period</Th>
                <Th className="text-right">
                  {isRevenue ? "Projected Revenue" : "Projected Customers"}
                </Th>
              </tr>
            </thead>
            <tbody>
              {forecast.points.map((pt) => (
                <tr key={pt.label}>
                  <Td className="font-medium text-[#111827]">{pt.label}</Td>
                  <Td className="text-right font-semibold text-[#374151]">
                    {formatValue(pt.predicted_value ?? 0)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
