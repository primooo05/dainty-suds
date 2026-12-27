import { useCallback, useEffect, useState } from "react";
import {
  type AdjustLoyaltyRequest,
  type CreateCustomerRequest_Deserialize,
  type CustomerRow_Serialize,
  type CustomerSummary,
  commands,
  type UpdateCustomerRequest_Deserialize,
} from "@/bindings";

import { useToast } from "@/components/ui";
import { domainEvents } from "@/lib/domainEvents";

const EMPTY_SUMMARY: CustomerSummary = {
  total_customers: 0,
  active_customers: 0,
  new_this_month: 0,
};

function upsertCustomer(
  list: CustomerRow_Serialize[],
  row: CustomerRow_Serialize,
): CustomerRow_Serialize[] {
  const idx = list.findIndex((item) => item.id === row.id);
  if (idx === -1) return [row, ...list];
  const next = list.slice();
  next[idx] = row;
  return next;
}

/** Data fetching and IPC mutations for Customers and Loyalty. */
export function useCustomers() {
  const toast = useToast();
  const [customers, setCustomers] = useState<CustomerRow_Serialize[]>([]);
  const [summary, setSummary] = useState<CustomerSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const refreshSummary = useCallback(async () => {
    const sumRes = await commands.getCustomerSummary();
    if (sumRes.status === "ok") setSummary(sumRes.data);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runMutation = useCallback(
    async (
      op: () => Promise<
        | { status: "ok"; data: CustomerRow_Serialize }
        | { status: "error"; error: { message: string } }
      >,
      successMsg: (data: CustomerRow_Serialize) => string,
    ): Promise<CustomerRow_Serialize | null> => {
      const res = await op();
      if (res.status === "ok") {
        toast.success("Success!", successMsg(res.data));
        setCustomers((prev) => upsertCustomer(prev, res.data));
        domainEvents.emit("audit_logs");
        void refreshSummary();
        return res.data;
      }
      toast.error("Action Failed", res.error.message);
      return null;
    },
    [refreshSummary, toast],
  );

  const toggleStatus = useCallback(
    async (customer: CustomerRow_Serialize) => {
      const nextStatus = customer.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      if (nextStatus === "INACTIVE") {
        const confirmed = await toast.confirm({
          title: "Deactivate Customer?",
          message: `"${customer.first_name} ${customer.last_name}" will be marked inactive. Order history and loyalty balance remain preserved.`,
          tone: "warning",
          confirmLabel: "Yes",
          cancelLabel: "No",
        });
        if (!confirmed) return null;
      }
      return runMutation(
        () => commands.setCustomerStatus(customer.id, nextStatus),
        (c) => `${c.first_name} ${c.last_name} is now ${nextStatus}.`,
      );
    },
    [runMutation, toast],
  );

  const createCustomer = useCallback(
    (req: CreateCustomerRequest_Deserialize) =>
      runMutation(
        () => commands.createCustomer(req),
        (c) => `Registered "${c.first_name} ${c.last_name}".`,
      ),
    [runMutation],
  );

  const updateCustomer = useCallback(
    (req: UpdateCustomerRequest_Deserialize) =>
      runMutation(
        () => commands.updateCustomer(req),
        (c) => `Updated "${c.first_name} ${c.last_name}".`,
      ),
    [runMutation],
  );

  const adjustLoyaltyPoints = useCallback(
    (req: AdjustLoyaltyRequest) =>
      runMutation(
        () => commands.adjustLoyaltyPoints(req),
        (c) => `Updated loyalty balance to ${c.loyalty_points} pts.`,
      ),
    [runMutation],
  );

  return {
    customers,
    summary,
    loading,
    error,
    refresh,
    createCustomer,
    updateCustomer,
    toggleStatus,
    adjustLoyaltyPoints,
  };
}
