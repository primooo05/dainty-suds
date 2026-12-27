import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import {
  type ChangeEvent,
  Children,
  isValidElement,
  type ReactNode,
  useMemo,
} from "react";
import { cn } from "@/lib/utils";
import { DEFAULT_CONTROL_CLASS } from "./Input";

interface SelectOptionItem {
  value: string;
  label: string;
  disabled?: boolean;
}

interface OptionElementProps {
  value?: string | number;
  disabled?: boolean;
  children?: ReactNode;
}

function getOptionText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getOptionText).join("");
  return "";
}

function extractOptions(children: ReactNode): SelectOptionItem[] {
  const items: SelectOptionItem[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionElementProps>(child)) return;
    if (child.type !== "option") return;
    const labelText = getOptionText(child.props.children);
    const value =
      child.props.value !== undefined ? String(child.props.value) : labelText;
    items.push({
      value,
      label: labelText,
      disabled: child.props.disabled,
    });
  });
  return items;
}

interface SelectProps {
  value?: string;
  defaultValue?: string;
  onChange?: (e: ChangeEvent<HTMLSelectElement>) => void;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  placeholder?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Custom-styled accessible Select built on Base UI `Select` (shadcn `base-nova` style).
 * Accepts standard `<option>` children and `onChange` so callers stay simple and free of native OS menus.
 */
export function Select({
  value,
  defaultValue,
  onChange,
  onValueChange,
  disabled,
  required,
  name,
  id,
  placeholder = "Select...",
  className,
  children,
}: SelectProps) {
  const options = useMemo(() => extractOptions(children), [children]);
  const itemsMap = useMemo(
    () =>
      Object.fromEntries(
        options.map((opt) => [opt.value, opt.label]),
      ) as Record<string, string>,
    [options],
  );

  const handleValueChange = (next: string | null) => {
    const resolved = next ?? "";
    onValueChange?.(resolved);
    if (onChange) {
      onChange({
        target: { value: resolved, name: name ?? "" },
        currentTarget: { value: resolved, name: name ?? "" },
      } as ChangeEvent<HTMLSelectElement>);
    }
  };

  return (
    <BaseSelect.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={handleValueChange}
      items={itemsMap}
      disabled={disabled}
      required={required}
      name={name}
      id={id}
    >
      <BaseSelect.Trigger
        className={cn(
          DEFAULT_CONTROL_CLASS,
          "inline-flex items-center justify-between gap-2 text-left text-sm text-[#16243b] cursor-pointer data-[disabled]:opacity-60 data-[disabled]:cursor-not-allowed data-[popup-open]:border-[#f19fac] data-[popup-open]:outline-2 data-[popup-open]:outline-[#fce7f3]",
          className,
        )}
      >
        <BaseSelect.Value className="truncate" placeholder={placeholder} />
        <BaseSelect.Icon className="shrink-0 text-[#6B7280] flex items-center">
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>

      <BaseSelect.Portal>
        <BaseSelect.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          alignItemWithTrigger={false}
          className="z-[60]"
        >
          <BaseSelect.Popup className="min-w-[var(--anchor-width)] max-h-[260px] overflow-y-auto rounded-xl border border-[#d9e2ef] bg-white p-1.5 shadow-[0_12px_28px_rgba(22,36,59,0.14)] outline-none">
            <BaseSelect.List className="flex flex-col gap-0.5 outline-none">
              {options.map((opt) => (
                <BaseSelect.Item
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.disabled}
                  className="flex w-full cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-[#30425c] outline-none transition-colors data-[highlighted]:bg-[#FCE7F3] data-[highlighted]:text-[#DB2777] data-[selected]:font-semibold data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <BaseSelect.ItemText>{opt.label}</BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator className="text-[#DB2777] flex items-center shrink-0">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  </BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
