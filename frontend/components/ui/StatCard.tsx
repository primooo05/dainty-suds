import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  accentClass: string;
  iconClass: string;
  active?: boolean;
  onClick?: () => void;
}

/**
 * Clickable metric/summary card that filters the table below.
 * Displays an active magenta ring when its filter is applied.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  accentClass,
  iconClass,
  active = false,
  onClick,
}: StatCardProps) {
  const classes = cn(
    "w-full text-left bg-white border rounded-[14px] p-4 transition-all",
    accentClass,
    onClick && "cursor-pointer hover:shadow-md hover:border-[#f3a0ad]",
    active
      ? "border-[#DB2777] ring-2 ring-[#DB2777] bg-[#fdf2f8]"
      : "border-[#d9e2ef]",
  );

  const content = (
    <div className="flex items-center gap-3">
      <div
        className={cn(
          "w-11 h-11 rounded-full grid place-items-center shrink-0",
          iconClass,
        )}
      >
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <div className="text-xs text-[#6B7280] font-semibold truncate">
          {label}
        </div>
        <div className="text-2xl font-bold text-[#111827]">{value}</div>
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={classes}
      >
        {content}
      </button>
    );
  }

  return <section className={classes}>{content}</section>;
}
