import {
  AlertTriangle,
  Archive,
  Banknote,
  RefreshCw,
  Users,
} from "lucide-react";
import { Alert, Button, Card, StatCard } from "@/components/ui";
import { formatPhp } from "@/lib/format";
import { DashboardCharts } from "./DashboardCharts";
import { DashboardForecastView } from "./DashboardForecastView";
import { DashboardSidePanels } from "./DashboardSidePanels";
import { type DashboardTab, useDashboard } from "./useDashboard";

export type { DashboardTab };

interface DashboardPageProps {
  tab: DashboardTab;
  onNavigateInventory: () => void;
  onNavigateCustomers: () => void;
}

export function DashboardPage({
  tab,
  onNavigateInventory,
  onNavigateCustomers,
}: DashboardPageProps) {
  const dash = useDashboard(tab);
  const summary = dash.summary;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold text-[#111827]">
            {tab === "OVERVIEW" ? "Dashboard" : "Forecasting"}
          </h1>
          <p className="m-0 text-sm text-[#6B7280]">
            {tab === "OVERVIEW"
              ? "Welcome back! Here's what's happening with your laundry business today."
              : "Estimated future revenue and customer growth based on past trends."}
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={dash.refresh}
          disabled={tab === "OVERVIEW" ? dash.loading : dash.forecastLoading}
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {dash.error && <Alert tone="error">{dash.error}</Alert>}

      {tab === "FORECASTING" ? (
        <DashboardForecastView
          granularity={dash.granularity}
          onGranularityChange={dash.setGranularity}
          forecastTarget={dash.forecastTarget}
          onForecastTargetChange={dash.setForecastTarget}
          forecast={dash.forecast}
          forecastLoading={dash.forecastLoading}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Customers"
              value={summary ? summary.total_customers.toLocaleString() : "—"}
              icon={Users}
              accentClass="border-l-4 border-l-[#3A7AFE]"
              iconClass="bg-[#EFF6FF] text-[#2794d9]"
              onClick={onNavigateCustomers}
            />
            <StatCard
              label="Total Orders"
              value={summary ? summary.total_orders.toLocaleString() : "—"}
              icon={Archive}
              accentClass="border-l-4 border-l-[#10B981]"
              iconClass="bg-[#E8F5E9] text-[#0e7a4b]"
            />
            <StatCard
              label="Total Earnings"
              value={summary ? formatPhp(summary.total_earnings_centavos) : "—"}
              icon={Banknote}
              accentClass="border-l-4 border-l-[#8556fd]"
              iconClass="bg-[#ece6ff] text-[#a727d9]"
            />
            <StatCard
              label="Low Stock Items"
              value={summary ? summary.low_stock_count.toLocaleString() : "—"}
              icon={AlertTriangle}
              accentClass="border-l-4 border-l-[#ff5a5a]"
              iconClass="bg-[#ffd2d2] text-[#d92727]"
              onClick={onNavigateInventory}
            />
          </div>

          {summary && (
            <Card className="px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#6B7280]">
                  Net Profit:
                </span>
                <span className="font-bold text-[#0e7a4b]">
                  {formatPhp(summary.total_profit_centavos)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#6B7280]">
                  Discounts Applied:
                </span>
                <span className="font-bold text-[#DB2777]">
                  {formatPhp(summary.total_discount_centavos)}
                </span>
              </div>
            </Card>
          )}

          {dash.loading && !summary ? (
            <Alert tone="info">Loading dashboard metrics...</Alert>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              <div className="lg:col-span-2">
                <DashboardCharts
                  granularity={dash.granularity}
                  onGranularityChange={dash.setGranularity}
                  revenueSeries={summary?.revenue_series ?? []}
                />
              </div>
              <DashboardSidePanels
                topServices={summary?.top_services ?? []}
                lowStockItems={summary?.low_stock_items ?? []}
                lowStockCount={summary?.low_stock_count ?? 0}
                onNavigateInventory={onNavigateInventory}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
