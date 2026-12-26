import { cn } from "@/lib/utils";

export interface ToggleOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface SegmentedToggleProps<T extends string> {
  options: ToggleOption<T>[];
  value: T | "";
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
}

/** Accessible pill toggle group for small fixed option sets (no business logic). */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  size = "sm",
  className,
}: SegmentedToggleProps<T>) {
  return (
    <div className={cn("flex gap-1.5", className)}>
      {options.map((opt) => {
        const selected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            title={opt.hint}
            aria-pressed={selected}
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex-1 border font-semibold cursor-pointer transition-all",
              size === "sm"
                ? "py-2 px-2 rounded-lg text-xs"
                : "py-2.5 px-3 rounded-xl text-sm",
              selected
                ? "bg-[#FCE7F3] border-[#DB2777] text-[#DB2777]"
                : "bg-white border-[#d9e2ef] text-[#4B5563] hover:border-[#f3a0ad]",
              selected && size === "md" && "bg-[#fdf2f8] ring-2 ring-[#DB2777]",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
