import { Search } from "lucide-react";
import type { ReactNode } from "react";
import type { CustomerRow_Serialize } from "@/bindings";
import { Alert, Badge, Button, Card, Field, Input } from "@/components/ui";
import type { CustomerDraft } from "./useCashier";

interface CustomerLookupCardProps {
  customerDraft: CustomerDraft;
  matchedCustomer: CustomerRow_Serialize | null;
  lookupDoneFor: string | null;
  lookingUp: boolean;
  headerActions?: ReactNode;
  onFieldChange: (field: keyof CustomerDraft, value: string) => void;
  onLookup: () => void;
}

export function CustomerLookupCard({
  customerDraft,
  matchedCustomer,
  lookupDoneFor,
  lookingUp,
  headerActions,
  onFieldChange,
  onLookup,
}: CustomerLookupCardProps) {
  const isMatched = matchedCustomer !== null;
  const isInactive = matchedCustomer?.status === "INACTIVE";

  return (
    <Card className="p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-[#111827] m-0">
            1. Customer
          </h2>
          {isMatched ? (
            <Badge tone={isInactive ? "danger" : "success"}>
              {isInactive
                ? "Inactive Customer"
                : `Existing • ${matchedCustomer.loyalty_points} pts`}
            </Badge>
          ) : lookupDoneFor ? (
            <Badge tone="rose">New — auto-registers at checkout</Badge>
          ) : null}
        </div>
        {headerActions}
      </div>

      {isInactive && (
        <Alert tone="warning">
          This customer is marked inactive. Reactivate them in the Customers
          page before creating an order.
        </Alert>
      )}

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Phone Number *">
            <Input
              required
              placeholder="09171234567"
              value={customerDraft.phone_number}
              onChange={(e) => onFieldChange("phone_number", e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onLookup();
                }
              }}
            />
          </Field>
        </div>
        <Button variant="secondary" disabled={lookingUp} onClick={onLookup}>
          <Search className="w-4 h-4" aria-hidden="true" />
          {lookingUp ? "Searching..." : "Look Up"}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="First Name *">
          <Input
            required
            disabled={isMatched}
            value={customerDraft.first_name}
            onChange={(e) => onFieldChange("first_name", e.target.value)}
          />
        </Field>
        <Field label="Middle Name">
          <Input
            disabled={isMatched}
            value={customerDraft.middle_name}
            onChange={(e) => onFieldChange("middle_name", e.target.value)}
          />
        </Field>
        <Field label="Last Name *">
          <Input
            required
            disabled={isMatched}
            value={customerDraft.last_name}
            onChange={(e) => onFieldChange("last_name", e.target.value)}
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Email (optional)">
          <Input
            type="email"
            disabled={isMatched}
            placeholder="customer@example.com"
            value={customerDraft.email}
            onChange={(e) => onFieldChange("email", e.target.value)}
          />
        </Field>
        <Field label="Address (optional)">
          <Input
            disabled={isMatched}
            value={customerDraft.address}
            onChange={(e) => onFieldChange("address", e.target.value)}
          />
        </Field>
      </div>
    </Card>
  );
}
