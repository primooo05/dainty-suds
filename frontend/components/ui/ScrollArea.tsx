import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ScrollAreaProps {
  children: ReactNode;
  className?: string;
  viewportClassName?: string;
}

/**
 * Reusable custom-styled scroll container built on Base UI `ScrollArea`
 * (matches the app's thin soft-pink scrollbar aesthetic).
 */
export function ScrollArea({
  children,
  className,
  viewportClassName,
}: ScrollAreaProps) {
  return (
    <BaseScrollArea.Root className={cn("relative overflow-hidden", className)}>
      <BaseScrollArea.Viewport
        className={cn(
          "h-full w-full max-h-[inherit] overflow-y-auto pr-2 outline-none",
          viewportClassName,
        )}
      >
        <BaseScrollArea.Content>{children}</BaseScrollArea.Content>
      </BaseScrollArea.Viewport>
      <BaseScrollArea.Scrollbar
        orientation="vertical"
        className="flex w-2 touch-none select-none rounded-full bg-transparent p-0.5 transition-opacity duration-150 opacity-0 data-[hovering]:opacity-100 data-[scrolling]:opacity-100"
      >
        <BaseScrollArea.Thumb className="relative flex-1 rounded-full bg-[#e6a4bd] hover:bg-[#DB2777] transition-colors" />
      </BaseScrollArea.Scrollbar>
    </BaseScrollArea.Root>
  );
}
