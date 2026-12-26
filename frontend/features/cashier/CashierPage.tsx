import { RefreshCw, RotateCcw } from "lucide-react";
import type { FormEvent } from "react";
import type { Session } from "@/bindings";
import { Alert, Button } from "@/components/ui";
import { getModulePermission } from "@/features/auth/rbac";
import { AddonGridCard } from "./AddonGridCard";
import { CustomerLookupCard } from "./CustomerLookupCard";
import { OrderQuoteSummary } from "./OrderQuoteSummary";
import { OrderSuccessModal } from "./OrderSuccessModal";
import { PaymentCard } from "./PaymentCard";
import { ServiceMachineCard } from "./ServiceMachineCard";
import { useCashier } from "./useCashier";

interface CashierPageProps {
  session: Session;
  onNavigateTracker: () => void;
}

export function CashierPage({ session, onNavigateTracker }: CashierPageProps) {
  const c = useCashier();
  const permission = getModulePermission(session.role, "CASHIER");
  const { draft } = c;

  const canSubmit =
    permission.canEdit &&
    !c.submitting &&
    !c.quoteLoading &&
    c.quote !== null &&
    draft.machineNo !== null &&
    !c.isInactiveCustomer;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    void c.submitOrder();
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold text-[#111827]">Cashier POS</h1>
          <p className="m-0 text-sm text-[#6B7280]">
            Create laundry orders with server-side pricing, stock deduction, and
            live tracking.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void c.loadCatalog()}
            disabled={c.loadingCatalog}
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={c.resetForm}>
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Clear Form
          </Button>
        </div>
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
            <div className="flex flex-col gap-5 min-w-0">
              <CustomerLookupCard
                customerDraft={draft.customerDraft}
                matchedCustomer={draft.matchedCustomer}
                lookupDoneFor={draft.lookupDoneFor}
                lookingUp={c.lookingUp}
                onFieldChange={c.updateCustomerField}
                onLookup={() => void c.lookupCustomer()}
                onClear={c.clearCustomer}
              />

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

              <AddonGridCard
                addons={c.catalog.addons}
                addonQtys={draft.addonQtys}
                maxAddonQty={c.catalog.max_addon_qty}
                onQuantityChange={c.setAddonQuantity}
              />

              <PaymentCard
                paymentType={draft.paymentType}
                referenceNumber={draft.referenceNumber}
                receiptEmail={draft.receiptEmail}
                onPaymentChange={(paymentType) => c.setField({ paymentType })}
                onReferenceChange={(referenceNumber) =>
                  c.setField({ referenceNumber })
                }
                onReceiptEmailChange={(receiptEmail) =>
                  c.setField({ receiptEmail })
                }
              />
            </div>

            <OrderQuoteSummary
              quote={c.quote}
              quoteLoading={c.quoteLoading}
              quoteError={c.quoteError}
              submitError={c.submitError}
              submitting={c.submitting}
              canSubmit={canSubmit}
            />
          </form>
        )
      )}

      <OrderSuccessModal
        order={c.lastOrder}
        onClose={c.dismissLastOrder}
        onViewTracker={onNavigateTracker}
      />
    </div>
  );
}
