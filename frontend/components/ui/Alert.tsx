import { cva, type VariantProps } from "class-variance-authority";
import {
  AlertTriangle,
  Check,
  HelpCircle,
  Info,
  type LucideIcon,
  X,
} from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Alert/notification banner matching reference `NotificationMFX.java`:
 * left 4px solid accent border, soft tinted surface, circular solid icon badge.
 */
export const alertVariants = cva(
  "flex items-center gap-3 text-sm border-l-4 shadow-[0_2px_10px_rgba(0,0,0,0.06)]",
  {
    variants: {
      tone: {
        success: "bg-[#E8F5E9] border-l-[#4CAF50] text-[#1b5e20]",
        error: "bg-[#FFEBEE] border-l-[#F44336] text-[#b71c1c]",
        warning: "bg-[#FFF3E0] border-l-[#FF9800] text-[#e65100]",
        info: "bg-[#E3F2FD] border-l-[#2196F3] text-[#0d47a1]",
        question: "bg-[#F3E5F5] border-l-[#9C27B0] text-[#4a148c]",
      },
      variant: {
        default: "px-3.5 py-3 rounded-lg",
        auth: "px-4 py-3 rounded-2xl",
        toast: "px-5 py-4 rounded-lg shadow-[0_2px_10px_rgba(0,0,0,0.15)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export type AlertTone = NonNullable<VariantProps<typeof alertVariants>["tone"]>;
export type AlertVariant = NonNullable<
  VariantProps<typeof alertVariants>["variant"]
>;

const TONE_META: Record<AlertTone, { icon: LucideIcon; circleClass: string }> =
  {
    success: { icon: Check, circleClass: "bg-[#4CAF50]" },
    error: { icon: X, circleClass: "bg-[#F44336]" },
    warning: { icon: AlertTriangle, circleClass: "bg-[#FF9800]" },
    info: { icon: Info, circleClass: "bg-[#2196F3]" },
    question: { icon: HelpCircle, circleClass: "bg-[#9C27B0]" },
  };

interface AlertProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "title">,
    VariantProps<typeof alertVariants> {
  tone: AlertTone;
  title?: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
  children: ReactNode;
}

export function Alert({
  tone,
  variant = "default",
  title,
  actions,
  onDismiss,
  className,
  children,
  ...rest
}: AlertProps) {
  const { icon: Icon, circleClass } = TONE_META[tone];
  const isProminent = variant === "toast" || Boolean(title);

  return (
    <div
      className={cn(alertVariants({ tone, variant }), className)}
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cn(
          "rounded-full grid place-items-center text-white shrink-0",
          isProminent ? "w-10 h-10" : "w-6 h-6",
          circleClass,
        )}
      >
        <Icon
          className={isProminent ? "w-5 h-5" : "w-3.5 h-3.5"}
          strokeWidth={2.5}
        />
      </span>

      <div className="min-w-0 flex-1 flex flex-col gap-1">
        {title && (
          <div className="text-[15px] font-bold leading-snug text-[#333333]">
            {title}
          </div>
        )}
        <div
          className={cn(
            "leading-snug",
            isProminent ? "text-[13.5px] text-[#555555]" : "",
          )}
        >
          {children}
        </div>
        {actions && (
          <div className="flex items-center gap-2 mt-1.5">{actions}</div>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="appearance-none border-0 bg-transparent p-1 rounded-md text-[#666666] hover:bg-black/5 cursor-pointer shrink-0 self-start"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
