import { cva, type VariantProps } from "class-variance-authority";
import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Shared look for default (admin) text controls: inputs and selects. */
export const DEFAULT_CONTROL_CLASS =
  "w-full px-3 py-[9px] border border-[#c6d3e3] rounded-lg font-normal bg-white focus:outline-2 focus:outline-[#9ec5f0] focus:border-[#1055a1]";

const authWrapperClass =
  "rounded-[28px] p-[2px] bg-[linear-gradient(to_left,#f3a0ad,#cca1c982)] transition-shadow duration-200 focus-within:bg-[#f19fac] focus-within:shadow-[0_0_25px_rgba(241,159,172,0.55)]";

export const inputVariants = cva("", {
  variants: {
    variant: {
      default: DEFAULT_CONTROL_CLASS,
      auth: "w-full rounded-[26px] bg-white px-4 text-[13px] font-normal text-[#333333] placeholder:text-black/35 border-0 outline-none",
    },
    compact: {
      true: "",
      false: "",
    },
  },
  compoundVariants: [
    { variant: "auth", compact: true, class: "py-2.5" },
    { variant: "auth", compact: false, class: "py-3" },
  ],
  defaultVariants: {
    variant: "default",
    compact: false,
  },
});

export type ControlVariant = NonNullable<
  VariantProps<typeof inputVariants>["variant"]
>;

interface InputProps
  extends InputHTMLAttributes<HTMLInputElement>,
    VariantProps<typeof inputVariants> {}

export function Input({
  variant = "default",
  compact = false,
  className,
  ...rest
}: InputProps) {
  if (variant === "auth") {
    return (
      <div className={authWrapperClass}>
        <input
          className={cn(inputVariants({ variant, compact }), className)}
          {...rest}
        />
      </div>
    );
  }

  return (
    <input
      className={cn(inputVariants({ variant, compact }), className)}
      {...rest}
    />
  );
}
