import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const alertVariants = cva("text-sm", {
  variants: {
    tone: {
      error: "bg-[#fef2f2] border border-[#fecaca] text-[#991b1b]",
      success: "bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46]",
      info: "bg-[#f0f4f9] text-[#3d506b]",
    },
    variant: {
      default: "px-3.5 py-3 rounded-[10px]",
      auth: "px-4 py-3 rounded-2xl",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export type AlertTone = NonNullable<VariantProps<typeof alertVariants>["tone"]>;
export type AlertVariant = NonNullable<
  VariantProps<typeof alertVariants>["variant"]
>;

interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  tone: AlertTone;
  children: ReactNode;
}

export function Alert({
  tone,
  variant,
  className,
  children,
  ...rest
}: AlertProps) {
  return (
    <div
      className={cn(alertVariants({ tone, variant }), className)}
      role={tone === "error" ? "alert" : undefined}
      {...rest}
    >
      {children}
    </div>
  );
}
