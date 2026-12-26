import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const cardVariants = cva("bg-white border rounded-[14px] p-6", {
  variants: {
    tone: {
      default: "border-[#d9e2ef]",
      danger: "border-[#fecaca]",
    },
  },
  defaultVariants: {
    tone: "default",
  },
});

export type CardTone = NonNullable<VariantProps<typeof cardVariants>["tone"]>;

interface CardProps
  extends HTMLAttributes<HTMLElement>,
    VariantProps<typeof cardVariants> {}

export function Card({ tone, className, ...rest }: CardProps) {
  return (
    <section className={cn(cardVariants({ tone }), className)} {...rest} />
  );
}
