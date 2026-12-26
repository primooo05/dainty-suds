import type { ReactNode } from "react";
import type { ControlVariant } from "./Input";

interface FieldProps {
  label: ReactNode;
  variant?: ControlVariant;
  children: ReactNode;
}

const VARIANT: Record<ControlVariant, string> = {
  default: "flex flex-col gap-1.5 text-[13px] font-semibold text-[#30425c]",
  auth: "flex flex-col gap-1.5 text-[13px] font-bold text-black/[0.54]",
};

/** Label wrapper pairing a caption with a single form control. */
export function Field({ label, variant = "default", children }: FieldProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: callers always pass the form control as `children`, nesting it inside the label.
    <label className={VARIANT[variant]}>
      <span>{label}</span>
      {children}
    </label>
  );
}
