import { useCallback, useEffect, useRef, useState } from "react";
import {
  commands,
  type DashboardSummary_Serialize,
  type ForecastResult,
  type ForecastTarget,
  type RevenueGranularity,
} from "@/bindings";

export type DashboardTab = "OVERVIEW" | "FORECASTING";

export function useDashboard(tab: DashboardTab) {
  const [granularity, setGranularity] = useState<RevenueGranularity>("MONTHLY");
  const [forecastTarget, setForecastTarget] =
    useState<ForecastTarget>("REVENUE");
  const [summary, setSummary] = useState<DashboardSummary_Serialize | null>(
    null,
  );
  const [forecast, setForecast] = useState<ForecastResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const loadedSummaryKeyRef = useRef<RevenueGranularity | null>(null);
  const loadedForecastKeyRef = useRef<string | null>(null);
  const summarySeqRef = useRef(0);
  const forecastSeqRef = useRef(0);

  const loadSummary = useCallback(async (g: RevenueGranularity) => {
    const seq = ++summarySeqRef.current;
    if (loadedSummaryKeyRef.current === null) setLoading(true);
    setSummaryError(null);
    const res = await commands.getDashboardSummary(g);
    if (seq !== summarySeqRef.current) return;
    if (res.status === "ok") {
      loadedSummaryKeyRef.current = g;
      setSummary(res.data);
    } else {
      setSummaryError(res.error.message);
    }
    setLoading(false);
  }, []);

  const loadForecast = useCallback(
    async (t: ForecastTarget, g: RevenueGranularity) => {
      const seq = ++forecastSeqRef.current;
      setForecastLoading(true);
      setForecastError(null);
      const res = await commands.getDashboardForecast(t, g);
      if (seq !== forecastSeqRef.current) return;
      if (res.status === "ok") {
        loadedForecastKeyRef.current = `${t}:${g}`;
        setForecast(res.data);
      } else {
        setForecastError(res.error.message);
      }
      setForecastLoading(false);
    },
    [],
  );

  useEffect(() => {
    if (tab !== "OVERVIEW") return;
    if (loadedSummaryKeyRef.current === granularity) return;
    void loadSummary(granularity);
  }, [tab, granularity, loadSummary]);

  useEffect(() => {
    if (tab !== "FORECASTING") return;
    const key = `${forecastTarget}:${granularity}`;
    if (loadedForecastKeyRef.current === key) return;
    void loadForecast(forecastTarget, granularity);
  }, [tab, forecastTarget, granularity, loadForecast]);

  const refresh = useCallback(() => {
    if (tab === "OVERVIEW") {
      void loadSummary(granularity);
    } else {
      void loadForecast(forecastTarget, granularity);
    }
  }, [tab, forecastTarget, granularity, loadForecast, loadSummary]);

  return {
    granularity,
    setGranularity,
    forecastTarget,
    setForecastTarget,
    summary,
    forecast,
    loading,
    forecastLoading,
    error: tab === "OVERVIEW" ? summaryError : forecastError,
    refresh,
  };
}
