import { useCallback, useEffect, useReducer, useState } from "react";
import {
  type CashierCatalog_Serialize,
  type CreatedOrder,
  type CustomerRow_Serialize,
  commands,
  type DeliveryType,
  type GarmentType,
  type OrderQuote,
  type PaymentType,
} from "@/bindings";
import { useToast } from "@/components/ui";
import { domainEvents } from "@/lib/domainEvents";

const QUOTE_DEBOUNCE_MS = 150;

/** UI-only weight presets matching reference cashier garment buttons. Server enforces max weight. */
const DEFAULT_WEIGHT_KG_BY_GARMENT: Record<GarmentType, string> = {
  MIXED: "4",
  LIGHT: "7",
  HEAVY: "10",
};

export interface CustomerDraft {
  phone_number: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  email: string;
  address: string;
}

const EMPTY_CUSTOMER: CustomerDraft = {
  phone_number: "",
  first_name: "",
  middle_name: "",
  last_name: "",
  email: "",
  address: "",
};

interface OrderDraftState {
  customerDraft: CustomerDraft;
  matchedCustomer: CustomerRow_Serialize | null;
  lookupDoneFor: string | null;
  serviceId: number | null;
  garmentType: GarmentType | "";
  weightKg: string;
  machineNo: number | null;
  rush: boolean;
  deliveryType: DeliveryType;
  paymentType: PaymentType;
  referenceNumber: string;
  receiptEmail: string;
  useLoyaltyPoints: boolean;
  addonQtys: Record<number, number>;
}

const INITIAL_DRAFT: OrderDraftState = {
  customerDraft: EMPTY_CUSTOMER,
  matchedCustomer: null,
  lookupDoneFor: null,
  serviceId: null,
  garmentType: "",
  weightKg: "4",
  machineNo: null,
  rush: false,
  deliveryType: "PICKUP",
  paymentType: "CASH",
  referenceNumber: "",
  receiptEmail: "",
  useLoyaltyPoints: false,
  addonQtys: {},
};

type DraftAction =
  | { type: "SET_FIELD"; patch: Partial<OrderDraftState> }
  | { type: "SET_CUSTOMER_FIELD"; field: keyof CustomerDraft; value: string }
  | {
      type: "MATCH_CUSTOMER";
      phone: string;
      customer: CustomerRow_Serialize | null;
    }
  | { type: "CLEAR_CUSTOMER" }
  | { type: "SET_GARMENT"; garment: GarmentType }
  | { type: "SET_ADDON_QTY"; productId: number; qty: number }
  | { type: "SYNC_CATALOG"; catalog: CashierCatalog_Serialize }
  | { type: "RESET" };

function draftReducer(
  state: OrderDraftState,
  action: DraftAction,
): OrderDraftState {
  switch (action.type) {
    case "SET_FIELD":
      return { ...state, ...action.patch };
    case "SET_CUSTOMER_FIELD": {
      const customerDraft = {
        ...state.customerDraft,
        [action.field]: action.value,
      };
      if (action.field === "phone_number") {
        return {
          ...state,
          customerDraft,
          matchedCustomer: null,
          lookupDoneFor: null,
          useLoyaltyPoints: false,
        };
      }
      return { ...state, customerDraft };
    }
    case "MATCH_CUSTOMER":
      if (!action.customer) {
        return {
          ...state,
          matchedCustomer: null,
          lookupDoneFor: action.phone,
          useLoyaltyPoints: false,
        };
      }
      return {
        ...state,
        matchedCustomer: action.customer,
        lookupDoneFor: action.phone,
        useLoyaltyPoints: false,
        receiptEmail: action.customer.email ?? "",
        customerDraft: {
          phone_number: action.customer.phone_number,
          first_name: action.customer.first_name,
          middle_name: action.customer.middle_name ?? "",
          last_name: action.customer.last_name,
          email: action.customer.email ?? "",
          address: action.customer.address ?? "",
        },
      };
    case "CLEAR_CUSTOMER":
      return {
        ...state,
        customerDraft: EMPTY_CUSTOMER,
        matchedCustomer: null,
        lookupDoneFor: null,
        receiptEmail: "",
        useLoyaltyPoints: false,
      };
    case "SET_GARMENT":
      return {
        ...state,
        garmentType: action.garment,
        weightKg: DEFAULT_WEIGHT_KG_BY_GARMENT[action.garment],
      };
    case "SET_ADDON_QTY": {
      const next = { ...state.addonQtys };
      if (action.qty <= 0) delete next[action.productId];
      else next[action.productId] = action.qty;
      return { ...state, addonQtys: next };
    }
    case "SYNC_CATALOG": {
      const serviceId =
        state.serviceId !== null &&
        action.catalog.services.some((s) => s.id === state.serviceId)
          ? state.serviceId
          : (action.catalog.services[0]?.id ?? null);
      const machineNo =
        state.machineNo !== null &&
        !action.catalog.occupied_machines.includes(state.machineNo)
          ? state.machineNo
          : (action.catalog.machine_numbers.find(
              (m) => !action.catalog.occupied_machines.includes(m),
            ) ?? null);
      return { ...state, serviceId, machineNo };
    }
    case "RESET":
      return {
        ...INITIAL_DRAFT,
        serviceId: state.serviceId,
        machineNo: state.machineNo,
      };
  }
}

function toAddonInputs(addonQtys: Record<number, number>) {
  return Object.entries(addonQtys)
    .filter(([, qty]) => qty > 0)
    .map(([productId, quantity]) => ({
      product_id: Number.parseInt(productId, 10),
      quantity,
    }));
}

/** View-state and typed IPC orchestration for Cashier POS. Zero pricing math runs client-side. */
export function useCashier() {
  const toast = useToast();
  const [catalog, setCatalog] = useState<CashierCatalog_Serialize | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [draft, dispatch] = useReducer(draftReducer, INITIAL_DRAFT);

  const [quote, setQuote] = useState<OrderQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastOrder, setLastOrder] = useState<CreatedOrder | null>(null);

  // Derived once here so hook and view never drift out of sync.
  const isInactiveCustomer = draft.matchedCustomer?.status === "INACTIVE";
  const canUseLoyalty =
    draft.matchedCustomer !== null &&
    draft.matchedCustomer.status === "ACTIVE" &&
    draft.matchedCustomer.loyalty_points > 0;
  const effectiveUseLoyalty = draft.useLoyaltyPoints && canUseLoyalty;

  const matchedCustomerId = draft.matchedCustomer?.id ?? null;

  const loadCatalog = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const res = await commands.getCashierCatalog();
      if (res.status === "ok") {
        setCatalog(res.data);
        dispatch({ type: "SYNC_CATALOG", catalog: res.data });
      } else {
        setCatalogError(res.error.message);
      }
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : "Failed to load POS catalog.",
      );
    } finally {
      if (!opts?.silent) setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Debounced server quote request to prevent IPC bursts during rapid addon/rush toggles.
  useEffect(() => {
    if (draft.serviceId === null) {
      setQuote(null);
      return;
    }
    let active = true;
    const serviceId = draft.serviceId;
    const timer = window.setTimeout(() => {
      setQuoteLoading(true);
      setQuoteError(null);
      void commands
        .calculateOrderQuote({
          customer_id: matchedCustomerId,
          service_id: serviceId,
          rush: draft.rush,
          use_loyalty_points: effectiveUseLoyalty,
          addons: toAddonInputs(draft.addonQtys),
        })
        .then((res) => {
          if (!active) return;
          if (res.status === "ok") setQuote(res.data);
          else {
            setQuote(null);
            setQuoteError(res.error.message);
          }
        })
        .catch((err) => {
          if (!active) return;
          setQuote(null);
          setQuoteError(
            err instanceof Error ? err.message : "Failed to compute quote.",
          );
        })
        .finally(() => {
          if (active) setQuoteLoading(false);
        });
    }, QUOTE_DEBOUNCE_MS);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    draft.addonQtys,
    matchedCustomerId,
    draft.rush,
    draft.serviceId,
    effectiveUseLoyalty,
  ]);

  const lookupCustomer = useCallback(async () => {
    const raw = draft.customerDraft.phone_number.trim();
    if (!raw) {
      toast.warning("Phone Required", "Enter a phone number to look up.");
      return;
    }
    setLookingUp(true);
    setSubmitError(null);
    try {
      const res = await commands.findCustomerByPhone(raw);
      if (res.status === "ok") {
        dispatch({ type: "MATCH_CUSTOMER", phone: raw, customer: res.data });
        if (res.data?.status === "INACTIVE") {
          toast.warning(
            "Inactive Customer",
            "Reactivate this customer in Customers before checkout.",
          );
        } else if (res.data) {
          toast.info(
            "Customer Found",
            `${res.data.first_name} ${res.data.last_name} (${res.data.loyalty_points} pts).`,
          );
        } else {
          toast.info(
            "New Customer",
            "No record found. Enter name details to auto-register at checkout.",
          );
        }
      } else {
        dispatch({ type: "MATCH_CUSTOMER", phone: "", customer: null });
        toast.error("Lookup Failed", res.error.message);
      }
    } finally {
      setLookingUp(false);
    }
  }, [draft.customerDraft.phone_number, toast]);

  const setAddonQuantity = (
    productId: number,
    nextQty: number,
    stockLimit: number | null,
  ) => {
    if (!catalog) return;
    const maxQty = catalog.max_addon_qty;
    const upper = stockLimit !== null ? Math.min(maxQty, stockLimit) : maxQty;
    dispatch({
      type: "SET_ADDON_QTY",
      productId,
      qty: Math.max(0, Math.min(upper, nextQty)),
    });
  };

  const resetForm = useCallback(() => {
    dispatch({ type: "RESET" });
    setSubmitError(null);
  }, []);

  const submitOrder = async (): Promise<boolean> => {
    setSubmitError(null);
    if (draft.serviceId === null) {
      setSubmitError("Please select a laundry service.");
      return false;
    }
    if (draft.machineNo === null) {
      setSubmitError("All washing machines are currently occupied.");
      return false;
    }
    const parsedKg = Number.parseFloat(draft.weightKg);
    if (!Number.isFinite(parsedKg) || parsedKg <= 0) {
      setSubmitError("Please enter a valid load weight in kg.");
      return false;
    }

    setSubmitting(true);
    try {
      const res = await commands.createOrder({
        customer: {
          phone_number: draft.customerDraft.phone_number,
          first_name: draft.customerDraft.first_name,
          middle_name: draft.customerDraft.middle_name.trim() || null,
          last_name: draft.customerDraft.last_name,
          email: draft.customerDraft.email.trim() || null,
          address: draft.customerDraft.address.trim() || null,
        },
        service_id: draft.serviceId,
        weight_grams: Math.round(parsedKg * 1000),
        garment_type: draft.garmentType || null,
        washing_machine_no: draft.machineNo,
        rush: draft.rush,
        delivery_type: draft.deliveryType,
        payment_type: draft.paymentType,
        use_loyalty_points: effectiveUseLoyalty,
        addons: toAddonInputs(draft.addonQtys),
        reference_number:
          draft.paymentType === "GCASH"
            ? draft.referenceNumber.trim() || null
            : null,
        receipt_email: draft.receiptEmail.trim() || null,
      });

      if (res.status === "ok") {
        setLastOrder(res.data);
        toast.success(
          "Order Created",
          `Order #${res.data.order_id} sent to tracking.`,
        );
        domainEvents.emitMany(["orders", "transactions", "audit_logs"]);
        resetForm();
        await loadCatalog({ silent: true });
        return true;
      }
      setSubmitError(res.error.message);
      toast.error("Checkout Failed", res.error.message);
      return false;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create order.";
      setSubmitError(message);
      toast.error("Checkout Failed", message);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  return {
    catalog,
    loadingCatalog,
    catalogError,
    loadCatalog,
    draft,
    isInactiveCustomer,
    canUseLoyalty,
    lookingUp,
    lookupCustomer,
    updateCustomerField: (field: keyof CustomerDraft, value: string) =>
      dispatch({ type: "SET_CUSTOMER_FIELD", field, value }),
    clearCustomer: () => dispatch({ type: "CLEAR_CUSTOMER" }),
    setField: (patch: Partial<OrderDraftState>) =>
      dispatch({ type: "SET_FIELD", patch }),
    selectGarmentType: (garment: GarmentType) =>
      dispatch({ type: "SET_GARMENT", garment }),
    setAddonQuantity,
    quote,
    quoteLoading,
    quoteError,
    submitting,
    submitError,
    submitOrder,
    resetForm,
    lastOrder,
    dismissLastOrder: () => setLastOrder(null),
  };
}
