import { ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/utils";

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

/** Accessible breadcrumb navigation trail (e.g. `History > Activity`). */
export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn("flex items-center", className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-[#6B7280] m-0 p-0 list-none">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <Fragment key={item.label}>
              {idx > 0 && (
                <li aria-hidden="true" className="text-[#9CA3AF]">
                  <ChevronRight className="w-4 h-4" />
                </li>
              )}
              <li>
                {!isLast && item.onClick ? (
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="font-medium text-[#6B7280] hover:text-[#DB2777] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DB2777] rounded cursor-pointer bg-transparent border-0 p-0 transition-colors"
                  >
                    {item.label}
                  </button>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={cn(
                      isLast ? "font-semibold text-[#111827]" : "font-medium",
                    )}
                  >
                    {item.label}
                  </span>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
