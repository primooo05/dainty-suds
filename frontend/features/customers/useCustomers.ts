import { useCallback, useEffect, useState } from "react";
import {
  type AdjustLoyaltyRequest,
  type CreateCustomerRequest_Deserialize,
  type CustomerRow_Serialize,
  type CustomerSummary,
  commands,
  type UpdateCustomerRequest_Deserialize,
} from "@/bindings";

const EMPTY_SUMMARY: CustomerSummary = {
  total_customers: 0,
  active_customers: 0,
  new_this_month: 0,
};

/** Data fetching and IPC mutations for Customers and Loyalty. */
export function useCustomers() {
  const [customers, setCustomers] = useState<CustomerRow_Serialize[]>([]);
  const [summary, setSummary] = useState<CustomerSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, sumRes] = await Promise.all([
        commands.listCustomers(),
        commands.getCustomerSummary(),
      ]);
      if (listRes.status === "ok") setCustomers(listRes.data);
      else setError(listRes.error.message);
      if (sumRes.status === "ok") setSummary(sumRes.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load customers.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runMutation = async <T>(
    op: () => Promise<
      | { status: "ok"; data: T }
      | { status: "error"; error: { message: string } }
    >,
    successMsg: (data: T) => string,
  ): Promise<T | null> => {
    setError(null);
    setNotice(null);
    const res = await op();
    if (res.status === "ok") {
      setNotice(successMsg(res.data));
      await refresh();
      return res.data;
    }
    setError(res.error.message);
    return null;
  };

  return {
    customers,
    summary,
    loading,
    error,
    notice,
    refresh,
    createCustomer: (req: CreateCustomerRequest_Deserialize) =>
      runMutation(
        () => commands.createCustomer(req),
        (c) => `Registered "${c.first_name} ${c.last_name}".`,
      ),
    updateCustomer: (req: UpdateCustomerRequest_Deserialize) =>
      runMutation(
        () => commands.updateCustomer(req),
        (c) => `Updated "${c.first_name} ${c.last_name}".`,
      ),
    toggleStatus: (customer: CustomerRow_Serialize) => {
      const nextStatus = customer.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      return runMutation(
        () => commands.setCustomerStatus(customer.id, nextStatus),
        (c) => `${c.first_name} ${c.last_name} is now ${nextStatus}.`,
      );
    },
    adjustLoyaltyPoints: (req: AdjustLoyaltyRequest) =>
      runMutation(
        () => commands.adjustLoyaltyPoints(req),
        (c) => `Updated loyalty balance to ${c.loyalty_points} pts.`,
      ),
  };
}
