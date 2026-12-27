import { Sparkles, WashingMachine } from "lucide-react";
import type { ReactNode } from "react";
import type {
  CashierCatalog_Serialize,
  CustomerRow_Serialize,
  DeliveryType,
  GarmentType,
} from "@/bindings";
import { Card, Field, Input, SegmentedToggle } from "@/components/ui";
import { formatPhp } from "@/lib/format";
import { cn } from "@/lib/utils";

const GARMENT_OPTIONS: { value: GarmentType; label: string; hint: string }[] = [
  { value: "MIXED", label: "Mixed", hint: "4 kg default" },
  { value: "LIGHT", label: "Light", hint: "7 kg default" },
  { value: "HEAVY", label: "Heavy", hint: "10 kg default" },
];

const DELIVERY_OPTIONS: { value: DeliveryType; label: string }[] = [
  { value: "PICKUP", label: "Pickup" },
  { value: "DELIVERY", label: "Delivery" },
];

interface ServiceMachineCardProps {
  catalog: CashierCatalog_Serialize;
  serviceId: number | null;
  machineNo: number | null;
  garmentType: GarmentType | "";
  weightKg: string;
  deliveryType: DeliveryType;
  rush: boolean;
  useLoyaltyPoints: boolean;
  canUseLoyalty: boolean;
  matchedCustomer: CustomerRow_Serialize | null;
  headerActions?: ReactNode;
  onSelectService: (id: number) => void;
  onSelectMachine: (no: number) => void;
  onSelectGarment: (g: GarmentType) => void;
  onWeightChange: (val: string) => void;
  onDeliveryChange: (d: DeliveryType) => void;
  onRushChange: (val: boolean) => void;
  onLoyaltyChange: (val: boolean) => void;
}

export function ServiceMachineCard({
  catalog,
  serviceId,
  machineNo,
  garmentType,
  weightKg,
  deliveryType,
  rush,
  useLoyaltyPoints,
  canUseLoyalty,
  matchedCustomer,
  headerActions,
  onSelectService,
  onSelectMachine,
  onSelectGarment,
  onWeightChange,
  onDeliveryChange,
  onRushChange,
  onLoyaltyChange,
}: ServiceMachineCardProps) {
  return (
    <Card className="p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#111827] m-0">
          2. Service & Machine
        </h2>
        {headerActions}
      </div>

      <div>
        <div className="text-xs font-semibold text-[#4B5563] mb-2">
          Select Service (flat price per load)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {catalog.services.map((svc) => {
            const selected = serviceId === svc.id;
            return (
              <button
                key={svc.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectService(svc.id)}
                className={cn(
                  "text-left rounded-xl border p-3 cursor-pointer transition-all bg-white",
                  selected
                    ? "border-[#DB2777] ring-2 ring-[#DB2777] bg-[#fdf2f8]"
                    : "border-[#d9e2ef] hover:border-[#f3a0ad]",
                )}
              >
                <div className="text-sm font-semibold text-[#111827]">
                  {svc.display_name}
                </div>
                <div className="text-sm font-bold text-[#DB2777] mt-1">
                  {formatPhp(svc.unit_price_centavos)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="text-xs font-semibold text-[#4B5563] mb-2">
          Washing Machine
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {catalog.machine_numbers.map((m) => {
            const occupied = catalog.occupied_machines.includes(m);
            const selected = machineNo === m && !occupied;
            return (
              <button
                key={m}
                type="button"
                disabled={occupied}
                aria-pressed={selected}
                onClick={() => onSelectMachine(m)}
                className={cn(
                  "flex items-center justify-center gap-2 rounded-xl border py-2.5 px-3 text-sm font-semibold transition-all",
                  occupied
                    ? "bg-[#f3f4f6] border-[#e5e7eb] text-[#9CA3AF] cursor-not-allowed"
                    : selected
                      ? "bg-[#fdf2f8] border-[#DB2777] ring-2 ring-[#DB2777] text-[#DB2777] cursor-pointer"
                      : "bg-white border-[#d9e2ef] text-[#374151] hover:border-[#f3a0ad] cursor-pointer",
                )}
              >
                <WashingMachine className="w-4 h-4" aria-hidden="true" />
                <span>
                  WM {m}
                  {occupied ? " (In Use)" : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <div className="text-xs font-semibold text-[#4B5563] mb-1.5">
            Garment Type (preset)
          </div>
          <SegmentedToggle
            options={GARMENT_OPTIONS}
            value={garmentType}
            onChange={onSelectGarment}
          />
        </div>

        <Field
          label={`Weight (kg, max ${(catalog.max_weight_grams / 1000).toFixed(0)} kg) *`}
        >
          <Input
            type="number"
            step="0.1"
            min="0.1"
            max={String(catalog.max_weight_grams / 1000)}
            required
            value={weightKg}
            onChange={(e) => onWeightChange(e.target.value)}
          />
        </Field>

        <div>
          <div className="text-xs font-semibold text-[#4B5563] mb-1.5">
            Fulfillment
          </div>
          <SegmentedToggle
            options={DELIVERY_OPTIONS}
            value={deliveryType}
            onChange={onDeliveryChange}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4 pt-1">
        <label className="inline-flex items-center gap-2 text-sm font-medium text-[#111827] cursor-pointer">
          <input
            type="checkbox"
            checked={rush}
            onChange={(e) => onRushChange(e.target.checked)}
            className="w-4 h-4 accent-[#DB2777]"
          />
          Rush Service (+{formatPhp(catalog.rush_fee_centavos)})
        </label>

        <label
          className={cn(
            "inline-flex items-center gap-2 text-sm font-medium",
            canUseLoyalty
              ? "text-[#111827] cursor-pointer"
              : "text-[#9CA3AF] cursor-not-allowed",
          )}
        >
          <input
            type="checkbox"
            disabled={!canUseLoyalty}
            checked={useLoyaltyPoints}
            onChange={(e) => onLoyaltyChange(e.target.checked)}
            className="w-4 h-4 accent-[#DB2777]"
          />
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          Redeem Loyalty Points
          {matchedCustomer
            ? ` (${matchedCustomer.loyalty_points} pts available)`
            : " (look up customer)"}
        </label>
      </div>
    </Card>
  );
}
