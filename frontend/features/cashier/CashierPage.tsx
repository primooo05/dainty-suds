import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { Session } from "@/bindings";
import { Alert, Button } from "@/components/ui";
import { getModulePermission } from "@/features/auth/rbac";
import { cn } from "@/lib/utils";
import { AddonGridCard } from "./AddonGridCard";
import { CustomerLookupCard } from "./CustomerLookupCard";
import { OrderQuoteSummary } from "./OrderQuoteSummary";
import { OrderReviewModal } from "./OrderReviewModal";
import { OrderSuccessModal } from "./OrderSuccessModal";
import { PaymentCard } from "./PaymentCard";
import { ServiceMachineCard } from "./ServiceMachineCard";
import { useCashier } from "./useCashier";

interface CashierPageProps {
  session: Session;
  onNavigateTracker: () => void;
}

const STEPS = [
  { id: 0, label: "Customer" },
  { id: 1, label: "Service & Machine" },
  { id: 2, label: "Add-ons" },
  { id: 3, label: "Payment" },
] as const;

type CashierStep = (typeof STEPS)[number]["id"];

export function CashierPage({ session, onNavigateTracker }: CashierPageProps) {
  const c = useCashier();
  const permission = getModulePermission(session.role, "CASHIER");
  const { draft } = c;
  const [step, setStep] = useState<CashierStep>(0);
  const [stepError, setStepError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const isCustomerStepValid =
    draft.customerDraft.phone_number.trim().length > 0 &&
    draft.customerDraft.first_name.trim().length > 0 &&
    draft.customerDraft.last_name.trim().length > 0 &&
    !c.isInactiveCustomer;

  const isServiceStepValid =
    draft.serviceId !== null && draft.machineNo !== null;

  const canSubmit =
    permission.canEdit &&
    !c.submitting &&
    !c.quoteLoading &&
    c.quote !== null &&
    isCustomerStepValid &&
    isServiceStepValid;

  const handleClearForm = () => {
    c.resetForm();
    setStep(0);
    setStepError(null);
    setReviewOpen(false);
  };

  const handleNext = () => {
    setStepError(null);
    if (step === 0) {
      if (c.isInactiveCustomer) {
        setStepError(
          "This customer is inactive. Reactivate them in Customers before continuing.",
        );
        return;
      }
      if (!isCustomerStepValid) {
        setStepError(
          "Enter phone number, first name, and last name (or look up an existing customer) before continuing.",
        );
        return;
      }
    }
    if (step === 1 && !isServiceStepValid) {
      setStepError(
        "Select a service and an available washing machine before continuing.",
      );
      return;
    }
    if (step < 3) setStep((step + 1) as CashierStep);
  };

  const handleBack = () => {
    setStepError(null);
    if (step > 0) setStep((step - 1) as CashierStep);
  };

  const handleStepClick = (target: CashierStep) => {
    setStepError(null);
    if (target <= step) {
      setStep(target);
      return;
    }
    if (target > 0 && !isCustomerStepValid) {
      setStepError("Complete customer details before jumping to later steps.");
      return;
    }
    if (target > 1 && !isServiceStepValid) {
      setStepError("Select a service and an available washing machine first.");
      return;
    }
    setStep(target);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      handleNext();
      return;
    }
    setReviewOpen(true);
  };

  const handleConfirmOrder = () => {
    if (!canSubmit) return;
    void c.submitOrder().then((ok) => {
      if (ok) {
        setReviewOpen(false);
        setStep(0);
        setStepError(null);
      }
    });
  };

  const utilityActions = (
    <Button variant="secondary" size="sm" onClick={handleClearForm}>
      <RotateCcw className="w-4 h-4" aria-hidden="true" />
      Clear Form
    </Button>
  );

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-[26px] font-bold text-[#111827]">Cashier POS</h1>
        <p className="m-0 text-sm text-[#6B7280]">
          Create laundry orders with server-side pricing, stock deduction, and
          live tracking.
        </p>
      </header>

      {c.catalogError && <Alert tone="error">{c.catalogError}</Alert>}

      {c.loadingCatalog && !c.catalog ? (
        <Alert tone="info">Loading services, add-ons, and machines...</Alert>
      ) : (
        c.catalog && (
          <form
            className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start"
            onSubmit={handleSubmit}
          >
            <div className="flex flex-col gap-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <nav
                  aria-label="Order steps"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {STEPS.map((s, idx) => {
                    const isCurrent = step === s.id;
                    const isCompleted = s.id < step;
                    return (
                      <div key={s.id} className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStepClick(s.id)}
                          aria-current={isCurrent ? "step" : undefined}
                          className={cn(
                            "appearance-none border rounded-full px-3 py-1 text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5",
                            isCurrent
                              ? "bg-[#FCE7F3] border-[#DB2777] text-[#DB2777]"
                              : isCompleted
                                ? "bg-white border-[#d9e2ef] text-[#111827] hover:border-[#DB2777]"
                                : "bg-white border-[#e6edf5] text-[#6B7280] hover:text-[#111827]",
                          )}
                        >
                          <span
                            className={cn(
                              "w-4 h-4 rounded-full grid place-items-center text-[10px] font-bold",
                              isCurrent
                                ? "bg-[#DB2777] text-white"
                                : isCompleted
                                  ? "bg-[#111827] text-white"
                                  : "bg-[#eef2f6] text-[#6B7280]",
                            )}
                          >
                            {s.id + 1}
                          </span>
                          {s.label}
                        </button>
                        {idx < STEPS.length - 1 && (
                          <span
                            className="text-[#CBD5E1] text-xs select-none"
                            aria-hidden="true"
                          >
                            /
                          </span>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </div>

              {stepError && <Alert tone="warning">{stepError}</Alert>}

              {step === 0 && (
                <CustomerLookupCard
                  customerDraft={draft.customerDraft}
                  matchedCustomer={draft.matchedCustomer}
                  lookupDoneFor={draft.lookupDoneFor}
                  lookingUp={c.lookingUp}
                  headerActions={utilityActions}
                  onFieldChange={c.updateCustomerField}
                  onLookup={() => void c.lookupCustomer()}
                />
              )}

              {step === 1 && (
                <ServiceMachineCard
                  catalog={c.catalog}
                  serviceId={draft.serviceId}
                  machineNo={draft.machineNo}
                  garmentType={draft.garmentType}
                  weightKg={draft.weightKg}
                  deliveryType={draft.deliveryType}
                  rush={draft.rush}
                  useLoyaltyPoints={draft.useLoyaltyPoints}
                  canUseLoyalty={c.canUseLoyalty}
                  matchedCustomer={draft.matchedCustomer}
                  headerActions={utilityActions}
                  onSelectService={(serviceId) => c.setField({ serviceId })}
                  onSelectMachine={(machineNo) => c.setField({ machineNo })}
                  onSelectGarment={c.selectGarmentType}
                  onWeightChange={(weightKg) => c.setField({ weightKg })}
                  onDeliveryChange={(deliveryType) =>
                    c.setField({ deliveryType })
                  }
                  onRushChange={(rush) => c.setField({ rush })}
                  onLoyaltyChange={(useLoyaltyPoints) =>
                    c.setField({ useLoyaltyPoints })
                  }
                />
              )}

              {step === 2 && (
                <AddonGridCard
                  addons={c.catalog.addons}
                  addonQtys={draft.addonQtys}
                  maxAddonQty={c.catalog.max_addon_qty}
                  headerActions={utilityActions}
                  onQuantityChange={c.setAddonQuantity}
                />
              )}

              {step === 3 && (
                <PaymentCard
                  paymentType={draft.paymentType}
                  referenceNumber={draft.referenceNumber}
                  receiptEmail={draft.receiptEmail}
                  headerActions={utilityActions}
                  onPaymentChange={(paymentType) => c.setField({ paymentType })}
                  onReferenceChange={(referenceNumber) =>
                    c.setField({ referenceNumber })
                  }
                  onReceiptEmailChange={(receiptEmail) =>
                    c.setField({ receiptEmail })
                  }
                />
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  variant="secondary"
                  disabled={step === 0}
                  onClick={handleBack}
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  Back
                </Button>
                {step < 3 && (
                  <Button onClick={handleNext}>
                    Next: {STEPS[step + 1].label}
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            <OrderQuoteSummary
              quote={c.quote}
              quoteLoading={c.quoteLoading}
              quoteError={c.quoteError}
              submitError={c.submitError}
              submitting={c.submitting}
              canSubmit={canSubmit}
              showSubmitButton={step === 3}
            />
          </form>
        )
      )}

      {c.catalog && (
        <OrderReviewModal
          open={reviewOpen}
          catalog={c.catalog}
          customerDraft={draft.customerDraft}
          isExistingCustomer={draft.matchedCustomer !== null}
          serviceId={draft.serviceId}
          machineNo={draft.machineNo}
          garmentType={draft.garmentType}
          weightKg={draft.weightKg}
          deliveryType={draft.deliveryType}
          rush={draft.rush}
          paymentType={draft.paymentType}
          referenceNumber={draft.referenceNumber}
          receiptEmail={draft.receiptEmail}
          addonQtys={draft.addonQtys}
          quote={c.quote}
          submitting={c.submitting}
          submitError={c.submitError}
          onClose={() => setReviewOpen(false)}
          onConfirm={handleConfirmOrder}
        />
      )}

      <OrderSuccessModal
        order={c.lastOrder}
        onClose={c.dismissLastOrder}
        onViewTracker={onNavigateTracker}
      />
    </div>
  );
}
