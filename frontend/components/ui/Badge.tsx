import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-block px-2 py-0.5 rounded-full text-[11px] font-bold",
  {
    variants: {
      tone: {
        info: "bg-[#e3f1ff] text-[#1055a1]",
        neutral: "bg-[#eef2f6] text-[#475569]",
        success: "bg-[#dcfce7] text-[#166534]",
        danger: "bg-[#fee2e2] text-[#991b1b]",
        rose: "bg-[#fce7ec] text-[#a94d66]",
      },
    },
    defaultVariants: {
      tone: "info",
    },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  children: ReactNode;
}

export function Badge({ tone, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...rest}>
      {children}
    </span>
  );
}
