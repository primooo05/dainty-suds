import { useCallback, useEffect, useRef, useState } from "react";
import {
  type AuditLogFilter_Deserialize,
  type AuditLogRow_Serialize,
  commands,
  type HistorySummary,
  type PageResponse,
  type SmsLogFilter_Deserialize,
  type SmsLogRow_Serialize,
  type SmsStats,
  type TransactionFilter_Deserialize,
  type TransactionHistoryRow,
  type TransactionStats,
} from "@/bindings";
import { domainEvents } from "@/lib/domainEvents";

export type HistoryView = "LANDING" | "ACTIVITY" | "TRANSACTIONS" | "SMS";

const DEFAULT_PAGE_SIZE = 5;

function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function emptyPage<T>(): PageResponse<T> {
  return {
    items: [],
    page: 1,
    page_size: DEFAULT_PAGE_SIZE,
    total_items: 0,
    total_pages: 1,
  };
}

export function useHistorySummary() {
  const [summary, setSummary] = useState<HistorySummary>({
    today_activities: 0,
    today_transactions: 0,
    today_sms_sent: 0,
    total_activities: 0,
    total_transactions: 0,
    total_sms: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    const res = await commands.getHistorySummary();
    if (seq !== seqRef.current) return;
    if (res.status === "ok") {
      setSummary(res.data);
    } else {
      setError(res.error.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const reload = () => {
      void load();
    };
    const unsubAudit = domainEvents.subscribe("audit_logs", reload);
    const unsubTx = domainEvents.subscribe("transactions", reload);
    const unsubSms = domainEvents.subscribe("sms_logs", reload);
    return () => {
      unsubAudit();
      unsubTx();
      unsubSms();
    };
  }, [load]);

  return { summary, loading, error, refresh: load };
}

export function useTransactionLogs() {
  const [search, setSearch] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageResponse<TransactionHistoryRow>>(() =>
    emptyPage(),
  );
  const [stats, setStats] = useState<TransactionStats>({
    total_count: 0,
    total_revenue_centavos: 0,
    completed_count: 0,
    pending_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const pageSeqRef = useRef(0);
  const statsSeqRef = useRef(0);

  const debouncedSearch = useDebouncedValue(search);

  const resetFilters = useCallback(() => {
    setSearch("");
    setPaymentMethod("ALL");
    setStatus("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }, []);

  const loadPage = useCallback(async () => {
    const seq = ++pageSeqRef.current;
    const filter: TransactionFilter_Deserialize = {
      search: debouncedSearch.trim() || null,
      payment_method: paymentMethod === "ALL" ? null : paymentMethod,
      status: status === "ALL" ? null : status,
      date_from: dateFrom || null,
      date_to: dateTo || null,
    };
    setLoading(true);
    setPageError(null);
    const pageRes = await commands.listTransactions(
      filter,
      page,
      DEFAULT_PAGE_SIZE,
    );
    if (seq !== pageSeqRef.current) return;
    if (pageRes.status === "ok") {
      setData(pageRes.data);
      setHasLoaded(true);
    } else {
      setPageError(pageRes.error.message);
    }
    setLoading(false);
  }, [debouncedSearch, paymentMethod, status, dateFrom, dateTo, page]);

  const loadStats = useCallback(async () => {
    const seq = ++statsSeqRef.current;
    const filter: TransactionFilter_Deserialize = {
      search: debouncedSearch.trim() || null,
      payment_method: paymentMethod === "ALL" ? null : paymentMethod,
      status: status === "ALL" ? null : status,
      date_from: dateFrom || null,
      date_to: dateTo || null,
    };
    setStatsError(null);
    const statsRes = await commands.getTransactionStats(filter);
    if (seq !== statsSeqRef.current) return;
    if (statsRes.status === "ok") {
      setStats(statsRes.data);
    } else {
      setStatsError(statsRes.error.message);
    }
  }, [debouncedSearch, paymentMethod, status, dateFrom, dateTo]);

  useEffect(() => {
    void refreshTick;
    void loadPage();
  }, [loadPage, refreshTick]);

  useEffect(() => {
    void refreshTick;
    void loadStats();
  }, [loadStats, refreshTick]);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    return domainEvents.subscribe("transactions", refresh);
  }, [refresh]);

  return {
    search,
    setSearch: (v: string) => {
      setSearch(v);
      setPage(1);
    },
    paymentMethod,
    setPaymentMethod: (v: string) => {
      setPaymentMethod(v);
      setPage(1);
    },
    status,
    setStatus: (v: string) => {
      setStatus(v);
      setPage(1);
    },
    dateFrom,
    setDateFrom: (v: string) => {
      setDateFrom(v);
      setPage(1);
    },
    dateTo,
    setDateTo: (v: string) => {
      setDateTo(v);
      setPage(1);
    },
    page,
    setPage,
    data,
    stats,
    loading,
    hasLoaded,
    error: pageError ?? statsError,
    resetFilters,
    refresh,
  };
}

export function useAuditLogs() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [actorRole, setActorRole] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageResponse<AuditLogRow_Serialize>>(() =>
    emptyPage(),
  );
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seqRef = useRef(0);

  const debouncedSearch = useDebouncedValue(search);

  const resetFilters = useCallback(() => {
    setSearch("");
    setCategory("ALL");
    setActorRole("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }, []);

  const load = useCallback(async () => {
    const seq = ++seqRef.current;
    const filter: AuditLogFilter_Deserialize = {
      search: debouncedSearch.trim() || null,
      category: category === "ALL" ? null : category,
      action: null,
      actor_role: actorRole === "ALL" ? null : actorRole,
      date_from: dateFrom || null,
      date_to: dateTo || null,
    };
    setLoading(true);
    setError(null);
    const res = await commands.listAuditLogs(filter, page, DEFAULT_PAGE_SIZE);
    if (seq !== seqRef.current) return;
    if (res.status === "ok") {
      setData(res.data);
      setHasLoaded(true);
    } else {
      setError(res.error.message);
    }
    setLoading(false);
  }, [debouncedSearch, category, actorRole, dateFrom, dateTo, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    return domainEvents.subscribe("audit_logs", () => {
      void load();
    });
  }, [load]);

  return {
    search,
    setSearch: (v: string) => {
      setSearch(v);
      setPage(1);
    },
    category,
    setCategory: (v: string) => {
      setCategory(v);
      setPage(1);
    },
    actorRole,
    setActorRole: (v: string) => {
      setActorRole(v);
      setPage(1);
    },
    dateFrom,
    setDateFrom: (v: string) => {
      setDateFrom(v);
      setPage(1);
    },
    dateTo,
    setDateTo: (v: string) => {
      setDateTo(v);
      setPage(1);
    },
    page,
    setPage,
    data,
    loading,
    hasLoaded,
    error,
    resetFilters,
    refresh: load,
  };
}

export function useSmsLogs() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [smsType, setSmsType] = useState("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PageResponse<SmsLogRow_Serialize>>(() =>
    emptyPage(),
  );
  const [stats, setStats] = useState<SmsStats>({
    total_count: 0,
    sent_count: 0,
    failed_count: 0,
    unique_recipients: 0,
    success_rate: 0,
  });
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const pageSeqRef = useRef(0);
  const statsSeqRef = useRef(0);

  const debouncedSearch = useDebouncedValue(search);

  const resetFilters = useCallback(() => {
    setSearch("");
    setStatus("ALL");
    setSmsType("ALL");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }, []);

  const loadPage = useCallback(async () => {
    const seq = ++pageSeqRef.current;
    const filter: SmsLogFilter_Deserialize = {
      search: debouncedSearch.trim() || null,
      status: status === "ALL" ? null : status,
      sms_type: smsType === "ALL" ? null : smsType,
      date_from: dateFrom || null,
      date_to: dateTo || null,
    };
    setLoading(true);
    setPageError(null);
    const pageRes = await commands.listSmsLogs(filter, page, DEFAULT_PAGE_SIZE);
    if (seq !== pageSeqRef.current) return;
    if (pageRes.status === "ok") {
      setData(pageRes.data);
      setHasLoaded(true);
    } else {
      setPageError(pageRes.error.message);
    }
    setLoading(false);
  }, [debouncedSearch, status, smsType, dateFrom, dateTo, page]);

  const loadStats = useCallback(async () => {
    const seq = ++statsSeqRef.current;
    const filter: SmsLogFilter_Deserialize = {
      search: debouncedSearch.trim() || null,
      status: status === "ALL" ? null : status,
      sms_type: smsType === "ALL" ? null : smsType,
      date_from: dateFrom || null,
      date_to: dateTo || null,
    };
    setStatsError(null);
    const statsRes = await commands.getSmsStats(filter);
    if (seq !== statsSeqRef.current) return;
    if (statsRes.status === "ok") {
      setStats(statsRes.data);
    } else {
      setStatsError(statsRes.error.message);
    }
  }, [debouncedSearch, status, smsType, dateFrom, dateTo]);

  useEffect(() => {
    void refreshTick;
    void loadPage();
  }, [loadPage, refreshTick]);

  useEffect(() => {
    void refreshTick;
    void loadStats();
  }, [loadStats, refreshTick]);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    return domainEvents.subscribe("sms_logs", refresh);
  }, [refresh]);

  return {
    search,
    setSearch: (v: string) => {
      setSearch(v);
      setPage(1);
    },
    status,
    setStatus: (v: string) => {
      setStatus(v);
      setPage(1);
    },
    smsType,
    setSmsType: (v: string) => {
      setSmsType(v);
      setPage(1);
    },
    dateFrom,
    setDateFrom: (v: string) => {
      setDateFrom(v);
      setPage(1);
    },
    dateTo,
    setDateTo: (v: string) => {
      setDateTo(v);
      setPage(1);
    },
    page,
    setPage,
    data,
    stats,
    loading,
    hasLoaded,
    error: pageError ?? statsError,
    resetFilters,
    refresh,
  };
}
