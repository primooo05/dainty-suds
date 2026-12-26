import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "appearance-none border-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        primary:
          "font-semibold text-white bg-[#1055a1] hover:not-disabled:bg-[#0c4584]",
        secondary:
          "font-semibold bg-[#eef3f9] text-[#1c314f] hover:not-disabled:bg-[#dde7f3]",
        auth: "w-full max-w-[266px] h-[52px] rounded-[23px] px-6 text-[15px] font-bold text-white bg-[linear-gradient(to_right,#f3a0ad,#b890b8)] shadow-[0_0_25px_rgba(241,159,172,0.55)] transition-all duration-200 hover:not-disabled:rounded-[35px] hover:not-disabled:bg-[linear-gradient(to_left,#f3a0ad,#cca1c982)]",
      },
      size: {
        md: "rounded-lg px-4 py-2.5 text-sm",
        sm: "rounded-lg px-2.5 py-1.5 text-xs",
      },
    },
    compoundVariants: [
      {
        variant: "auth",
        size: ["md", "sm"],
        class: "rounded-[23px] px-6 py-0 text-[15px]",
      },
    ],
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;
export type ButtonSize = NonNullable<
  VariantProps<typeof buttonVariants>["size"]
>;

interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({
  variant,
  size,
  type = "button",
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...rest}
    />
  );
}
