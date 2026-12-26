import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ChartDatum {
  label: string;
  value: number;
}

interface BaseChartProps {
  data: ChartDatum[];
  height?: number;
  color?: string;
  valueLabel?: string;
  valueFormatter?: (value: number) => string;
  xLabelFormatter?: (label: string) => string;
  yTickFormatter?: (value: number) => string;
  emptyMessage?: string;
}

function toNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const parsed = Number(raw ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Reusable responsive bar chart built on Recharts.
 * Accepts pre-aggregated series data only (no business math inside).
 */
export function BarSeriesChart({
  data,
  height = 280,
  color = "#DB2777",
  valueLabel = "Value",
  valueFormatter = (v) => String(v),
  xLabelFormatter = (l) => l,
  yTickFormatter = (v) => String(v),
  emptyMessage = "No data available for this period.",
}: BaseChartProps) {
  if (data.length === 0) {
    return (
      <div
        className="grid place-items-center text-sm text-[#6B7280] bg-[#f8fafc] border border-dashed border-[#d9e2ef] rounded-xl"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="label"
            tickFormatter={xLabelFormatter}
            tick={{ fill: "#6B7280", fontSize: 12 }}
            axisLine={{ stroke: "#E5E7EB" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={yTickFormatter}
            tick={{ fill: "#6B7280", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={64}
          />
          <Tooltip
            formatter={(val) => [valueFormatter(toNumber(val)), valueLabel]}
            labelFormatter={(lbl) => xLabelFormatter(String(lbl ?? ""))}
            contentStyle={{
              borderRadius: "10px",
              borderColor: "#E5E7EB",
              fontSize: "12px",
            }}
          />
          <Bar
            dataKey="value"
            fill={color}
            radius={[6, 6, 0, 0]}
            maxBarSize={48}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/**
 * Reusable responsive line chart built on Recharts (ideal for trend forecasts).
 */
export function LineSeriesChart({
  data,
  height = 200,
  color = "#3A7AFE",
  valueLabel = "Predicted",
  valueFormatter = (v) => String(v),
  xLabelFormatter = (l) => l,
  yTickFormatter = (v) => String(v),
  emptyMessage = "Not enough data to plot trend.",
}: BaseChartProps) {
  if (data.length === 0) {
    return (
      <div
        className="grid place-items-center text-sm text-[#6B7280] bg-[#f8fafc] border border-dashed border-[#d9e2ef] rounded-xl"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="label"
            tickFormatter={xLabelFormatter}
            tick={{ fill: "#6B7280", fontSize: 11 }}
            axisLine={{ stroke: "#E5E7EB" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={yTickFormatter}
            tick={{ fill: "#6B7280", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={64}
          />
          <Tooltip
            formatter={(val) => [valueFormatter(toNumber(val)), valueLabel]}
            labelFormatter={(lbl) => xLabelFormatter(String(lbl ?? ""))}
            contentStyle={{
              borderRadius: "10px",
              borderColor: "#E5E7EB",
              fontSize: "12px",
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2.5}
            dot={{ r: 4, fill: color }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
