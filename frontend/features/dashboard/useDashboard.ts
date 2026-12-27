import { useCallback, useEffect, useRef, useState } from "react";
import {
  commands,
  type DashboardSummary_Serialize,
  type ForecastResult,
  type ForecastTarget,
  type RevenueGranularity,
} from "@/bindings";

export function useDashboard() {
  const [granularity, setGranularity] = useState<RevenueGranularity>("MONTHLY");
  const [forecastTarget, setForecastTarget] =
    useState<ForecastTarget>("REVENUE");
  const [summary, setSummary] = useState<DashboardSummary_Serialize | null>(
    null,
  );
  const [forecast, setForecast] = useState<ForecastResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [forecastLoading, setForecastLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);
  const summarySeqRef = useRef(0);
  const forecastSeqRef = useRef(0);

  const loadSummary = useCallback(async (g: RevenueGranularity) => {
    const seq = ++summarySeqRef.current;
    if (!hasLoadedRef.current) setLoading(true);
    setError(null);
    const res = await commands.getDashboardSummary(g);
    if (seq !== summarySeqRef.current) return;
    if (res.status === "ok") {
      hasLoadedRef.current = true;
      setSummary(res.data);
    } else {
      setError(res.error.message);
    }
    setLoading(false);
  }, []);

  const loadForecast = useCallback(
    async (t: ForecastTarget, g: RevenueGranularity) => {
      const seq = ++forecastSeqRef.current;
      setForecastLoading(true);
      const res = await commands.getDashboardForecast(t, g);
      if (seq !== forecastSeqRef.current) return;
      if (res.status === "ok") {
        setForecast(res.data);
      } else {
        setError(res.error.message);
      }
      setForecastLoading(false);
    },
    [],
  );

  useEffect(() => {
    void loadSummary(granularity);
  }, [granularity, loadSummary]);

  useEffect(() => {
    void loadForecast(forecastTarget, granularity);
  }, [forecastTarget, granularity, loadForecast]);

  const refresh = useCallback(() => {
    void loadSummary(granularity);
    void loadForecast(forecastTarget, granularity);
  }, [forecastTarget, granularity, loadForecast, loadSummary]);

  return {
    granularity,
    setGranularity,
    forecastTarget,
    setForecastTarget,
    summary,
    forecast,
    loading,
    forecastLoading,
    error,
    refresh,
  };
}
