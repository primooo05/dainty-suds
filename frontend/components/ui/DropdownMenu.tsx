import { Menu } from "@base-ui/react/menu";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Reusable accessible dropdown menu built on Base UI `Menu` (shadcn `base-nova` style). */
export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuGroup = Menu.Group;
export const DropdownMenuRadioGroup = Menu.RadioGroup;

interface DropdownMenuContentProps extends ComponentProps<typeof Menu.Popup> {
  align?: ComponentProps<typeof Menu.Positioner>["align"];
  side?: ComponentProps<typeof Menu.Positioner>["side"];
  sideOffset?: ComponentProps<typeof Menu.Positioner>["sideOffset"];
}

export function DropdownMenuContent({
  align = "end",
  side = "bottom",
  sideOffset = 6,
  className,
  children,
  ...rest
}: DropdownMenuContentProps) {
  return (
    <Menu.Portal>
      <Menu.Positioner align={align} side={side} sideOffset={sideOffset}>
        <Menu.Popup
          className={cn(
            "z-50 min-w-[180px] rounded-xl border border-[#d9e2ef] bg-white p-1.5 shadow-[0_12px_28px_rgba(22,36,59,0.12)] outline-none",
            className,
          )}
          {...rest}
        >
          {children}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

interface DropdownMenuItemProps extends ComponentProps<typeof Menu.Item> {
  variant?: "default" | "destructive";
}

export function DropdownMenuItem({
  variant = "default",
  className,
  ...rest
}: DropdownMenuItemProps) {
  return (
    <Menu.Item
      className={cn(
        "flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        variant === "destructive"
          ? "text-[#DC2626] data-[highlighted]:bg-[#FEF2F2]"
          : "text-[#30425c] data-[highlighted]:bg-[#FCE7F3] data-[highlighted]:text-[#DB2777]",
        className,
      )}
      {...rest}
    />
  );
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  ...rest
}: ComponentProps<typeof Menu.CheckboxItem>) {
  return (
    <Menu.CheckboxItem
      className={cn(
        "flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-[#30425c] outline-none transition-colors data-[highlighted]:bg-[#FCE7F3] data-[highlighted]:text-[#DB2777] data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...rest}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        <Menu.CheckboxItemIndicator>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </Menu.CheckboxItemIndicator>
      </span>
      <span className="flex-1">{children}</span>
    </Menu.CheckboxItem>
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...rest
}: ComponentProps<typeof Menu.RadioItem>) {
  return (
    <Menu.RadioItem
      className={cn(
        "flex w-full cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-[#30425c] outline-none transition-colors data-[highlighted]:bg-[#FCE7F3] data-[highlighted]:text-[#DB2777] data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className,
      )}
      {...rest}
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        <Menu.RadioItemIndicator>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </Menu.RadioItemIndicator>
      </span>
      <span className="flex-1">{children}</span>
    </Menu.RadioItem>
  );
}

export function DropdownMenuLabel({
  className,
  ...rest
}: ComponentProps<typeof Menu.GroupLabel>) {
  return (
    <Menu.GroupLabel
      className={cn(
        "px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.04em] text-[#9CA3AF]",
        className,
      )}
      {...rest}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...rest
}: ComponentProps<typeof Menu.Separator>) {
  return (
    <Menu.Separator
      className={cn("my-1 h-px bg-[#e6edf5]", className)}
      {...rest}
    />
  );
}
