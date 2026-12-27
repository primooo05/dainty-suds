import { Popover } from "@base-ui/react/popover";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { type KeyboardEvent, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface FilterOption {
  value: string;
  label: string;
}

export interface SelectFilterDef {
  kind: "select";
  key: string;
  label: string;
  hint: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
}

export interface DateRangeFilterDef {
  kind: "date-range";
  key: string;
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
}

export type FilterFieldDef = SelectFilterDef | DateRangeFilterDef;

interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters: FilterFieldDef[];
  onClearAll: () => void;
  className?: string;
}

type DateMode = "after" | "before" | "during";
type ActivePane =
  | { kind: "root" }
  | { kind: "select"; key: string }
  | { kind: "date"; key: string; mode: DateMode };

interface ActiveChip {
  id: string;
  token: string;
  display: string;
  onRemove: () => void;
}

function toIsoLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getDatePresets(): { label: string; from: string; to: string }[] {
  const now = new Date();
  const today = toIsoLocalDate(now);
  const subDays = (n: number) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);
    return toIsoLocalDate(dt);
  };
  const monthStart = toIsoLocalDate(
    new Date(now.getFullYear(), now.getMonth(), 1),
  );
  return [
    { label: "Today", from: today, to: today },
    { label: "Last 7d", from: subDays(6), to: today },
    { label: "Last 30d", from: subDays(29), to: today },
    { label: "This month", from: monthStart, to: today },
  ];
}

const DATE_MODE_META: { mode: DateMode; token: string; hint: string }[] = [
  { mode: "after", token: "after", hint: "Entries on or after a date" },
  { mode: "before", token: "before", hint: "Entries on or before a date" },
  { mode: "during", token: "during", hint: "Entries on a specific date" },
];

/** Discord-inspired single-row search bar with removable filter chips and popover options. */
export function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Search...",
  filters,
  onClearAll,
  className,
}: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState<ActivePane>({ kind: "root" });
  const inputRef = useRef<HTMLInputElement>(null);

  const chips = useMemo<ActiveChip[]>(() => {
    const result: ActiveChip[] = [];
    for (const f of filters) {
      if (f.kind === "select") {
        if (f.value !== "ALL") {
          const label =
            f.options.find((o) => o.value === f.value)?.label ?? f.value;
          result.push({
            id: f.key,
            token: f.key,
            display: label,
            onRemove: () => f.onChange("ALL"),
          });
        }
      } else if (f.from && f.to && f.from === f.to) {
        result.push({
          id: `${f.key}:during`,
          token: "during",
          display: formatShortDate(f.from),
          onRemove: () => f.onChange("", ""),
        });
      } else {
        if (f.from) {
          result.push({
            id: `${f.key}:after`,
            token: "after",
            display: formatShortDate(f.from),
            onRemove: () => f.onChange("", f.to),
          });
        }
        if (f.to) {
          result.push({
            id: `${f.key}:before`,
            token: "before",
            display: formatShortDate(f.to),
            onRemove: () => f.onChange(f.from, ""),
          });
        }
      }
    }
    return result;
  }, [filters]);

  const hasAnyActive = search.trim().length > 0 || chips.length > 0;
  const presets = useMemo(getDatePresets, []);
  const dateField = filters.find(
    (f): f is DateRangeFilterDef => f.kind === "date-range",
  );
  const activeSelect =
    pane.kind === "select"
      ? filters.find(
          (f): f is SelectFilterDef =>
            f.kind === "select" && f.key === pane.key,
        )
      : undefined;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setPane({ kind: "root" });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && search === "" && chips.length > 0) {
      chips[chips.length - 1].onRemove();
    }
  };

  const applyDateValue = (mode: DateMode, val: string) => {
    if (!dateField) return;
    if (mode === "during") {
      dateField.onChange(val, val);
    } else if (mode === "after") {
      dateField.onChange(val, dateField.to);
    } else {
      dateField.onChange(dateField.from, val);
    }
  };

  const activeDateValue =
    pane.kind === "date" && dateField
      ? pane.mode === "before"
        ? dateField.to
        : dateField.from
      : "";

  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn(
          "flex flex-wrap items-center gap-1.5 min-h-[42px] px-2.5 py-1.5 rounded-xl border border-[#c6d3e3] bg-white transition-colors focus-within:border-[#DB2777] focus-within:ring-2 focus-within:ring-[#FCE7F3]",
        )}
      >
        <Search
          className="w-4 h-4 text-[#9CA3AF] shrink-0 ml-0.5"
          aria-hidden="true"
        />

        {chips.map((chip) => (
          <span
            key={chip.id}
            className="inline-flex items-center gap-1 rounded-md bg-[#fdf2f8] border border-[#fbcfe8] px-2 py-0.5 text-xs font-medium text-[#111827] max-w-full"
          >
            <span className="text-[#DB2777] font-semibold">{chip.token}:</span>
            <span className="truncate">{chip.display}</span>
            <button
              type="button"
              onClick={chip.onRemove}
              aria-label={`Remove ${chip.token} filter`}
              className="ml-0.5 rounded-sm text-[#9CA3AF] hover:text-[#DB2777] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#DB2777] cursor-pointer bg-transparent border-0 p-0 flex items-center"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </span>
        ))}

        <input
          ref={inputRef}
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={chips.length > 0 ? "Search..." : searchPlaceholder}
          className="flex-1 min-w-[140px] bg-transparent border-0 outline-none text-sm text-[#111827] placeholder:text-[#9CA3AF] py-0.5"
        />

        {hasAnyActive && (
          <button
            type="button"
            onClick={() => {
              onClearAll();
              inputRef.current?.focus();
            }}
            aria-label="Clear all filters"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[#6B7280] hover:bg-[#f3f4f6] hover:text-[#111827] cursor-pointer bg-transparent border-0 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Clear
          </button>
        )}

        <Popover.Root open={open} onOpenChange={handleOpenChange}>
          <Popover.Trigger
            aria-label="Add filter"
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer transition-colors",
              open
                ? "bg-[#fdf2f8] border-[#f9a8d4] text-[#DB2777]"
                : "bg-[#f8fafc] border-[#d9e2ef] text-[#30425c] hover:bg-[#fdf2f8] hover:border-[#f9a8d4] hover:text-[#DB2777]",
            )}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Filter
          </Popover.Trigger>

          <Popover.Portal>
            <Popover.Positioner
              align="end"
              side="bottom"
              sideOffset={8}
              className="z-[60]"
            >
              <Popover.Popup className="w-72 rounded-xl border border-[#d9e2ef] bg-white p-2 shadow-[0_14px_32px_rgba(22,36,59,0.14)] outline-none">
                {pane.kind === "root" && (
                  <div className="flex flex-col gap-1">
                    <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                      Search Options
                    </div>

                    {filters
                      .filter((f): f is SelectFilterDef => f.kind === "select")
                      .map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() =>
                            setPane({ kind: "select", key: f.key })
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#fdf2f8] transition-colors cursor-pointer bg-transparent border-0 group"
                        >
                          <div className="min-w-0">
                            <span className="text-sm font-semibold text-[#111827] group-hover:text-[#DB2777]">
                              {f.key}:
                            </span>{" "}
                            <span className="text-xs text-[#6B7280]">
                              {f.hint}
                            </span>
                          </div>
                          <ChevronRight
                            className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0"
                            aria-hidden="true"
                          />
                        </button>
                      ))}

                    {dateField && (
                      <>
                        <div className="my-1 border-t border-[#e5e7eb]" />
                        {DATE_MODE_META.map((meta) => (
                          <button
                            key={meta.mode}
                            type="button"
                            onClick={() =>
                              setPane({
                                kind: "date",
                                key: dateField.key,
                                mode: meta.mode,
                              })
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#fdf2f8] transition-colors cursor-pointer bg-transparent border-0 group"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Calendar
                                className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:text-[#DB2777] shrink-0"
                                aria-hidden="true"
                              />
                              <div className="truncate">
                                <span className="text-sm font-semibold text-[#111827] group-hover:text-[#DB2777]">
                                  {meta.token}:
                                </span>{" "}
                                <span className="text-xs text-[#6B7280]">
                                  {meta.hint}
                                </span>
                              </div>
                            </div>
                            <ChevronRight
                              className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0"
                              aria-hidden="true"
                            />
                          </button>
                        ))}

                        <div className="mt-1 pt-1.5 border-t border-[#e5e7eb] px-1">
                          <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                            Quick Dates
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            {presets.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  dateField.onChange(preset.from, preset.to);
                                  handleOpenChange(false);
                                }}
                                className="rounded-md bg-[#f8fafc] border border-[#e5e7eb] px-2 py-1 text-xs font-medium text-[#30425c] hover:bg-[#fdf2f8] hover:border-[#f9a8d4] hover:text-[#DB2777] cursor-pointer transition-colors"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {pane.kind === "select" && activeSelect && (
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => setPane({ kind: "root" })}
                      className="flex items-center gap-1.5 px-2 py-1 text-xs font-bold text-[#6B7280] hover:text-[#111827] cursor-pointer bg-transparent border-0 w-fit"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      {activeSelect.key}: ({activeSelect.label})
                    </button>
                    <div className="max-h-56 overflow-y-auto flex flex-col gap-0.5">
                      {activeSelect.options.map((opt) => {
                        const selected = activeSelect.value === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              activeSelect.onChange(opt.value);
                              handleOpenChange(false);
                            }}
                            className={cn(
                              "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm text-left cursor-pointer border-0 transition-colors",
                              selected
                                ? "bg-[#fdf2f8] text-[#DB2777] font-semibold"
                                : "bg-transparent text-[#30425c] hover:bg-[#f8fafc] font-medium",
                            )}
                          >
                            <span>{opt.label}</span>
                            {selected && (
                              <Check
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {pane.kind === "date" && dateField && (
                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPane({ kind: "root" })}
                      className="flex items-center gap-1.5 px-1 py-0.5 text-xs font-bold text-[#6B7280] hover:text-[#111827] cursor-pointer bg-transparent border-0 w-fit"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      {pane.mode}:
                    </button>
                    <input
                      type="date"
                      aria-label={`Filter ${pane.mode} date`}
                      value={activeDateValue}
                      onChange={(e) => {
                        applyDateValue(pane.mode, e.target.value);
                        if (e.target.value) handleOpenChange(false);
                      }}
                      className="w-full px-3 py-2 border border-[#c6d3e3] rounded-lg text-sm text-[#111827] bg-white focus:outline-2 focus:outline-[#f9a8d4] focus:border-[#DB2777]"
                    />
                    {activeDateValue && (
                      <button
                        type="button"
                        onClick={() => {
                          applyDateValue(pane.mode, "");
                          handleOpenChange(false);
                        }}
                        className="self-end text-xs font-semibold text-[#DC2626] hover:underline bg-transparent border-0 p-1 cursor-pointer"
                      >
                        Clear date
                      </button>
                    )}
                  </div>
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </div>
  );
}
