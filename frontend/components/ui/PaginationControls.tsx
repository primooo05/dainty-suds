import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Button } from "./Button";

interface PaginationControlsProps {
  page: number;
  totalPages: number;
  totalItems: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
}

/** Server-backed pagination control bar mirroring reference First/Prev/Page/Next/Last UX. */
export function PaginationControls({
  page,
  totalPages,
  totalItems,
  disabled = false,
  onPageChange,
}: PaginationControlsProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const canPrev = !disabled && page > 1;
  const canNext = !disabled && page < safeTotalPages;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5E7EB]">
      <span className="text-xs text-[#6B7280] font-medium">
        {totalItems.toLocaleString()} {totalItems === 1 ? "record" : "records"}
      </span>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!canPrev}
          onClick={() => onPageChange(1)}
        >
          <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
          First
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canPrev}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          Prev
        </Button>
        <span className="px-3 text-xs font-bold text-[#111827]">
          Page {page} of {safeTotalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canNext}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canNext}
          onClick={() => onPageChange(safeTotalPages)}
        >
          Last
          <ChevronsRight className="w-4 h-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
