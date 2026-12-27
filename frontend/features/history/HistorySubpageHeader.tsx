import { RefreshCw } from "lucide-react";
import { Breadcrumb, Button } from "@/components/ui";
import type { HistoryView } from "./useHistory";

interface HistorySubpageHeaderProps {
  activeView: Exclude<HistoryView, "LANDING">;
  title: string;
  subtitle: string;
  loading: boolean;
  onNavigate: (view: HistoryView) => void;
  onRefresh: () => void;
}

const CRUMB_LABELS: Record<Exclude<HistoryView, "LANDING">, string> = {
  ACTIVITY: "Activity",
  TRANSACTIONS: "Transaction",
  SMS: "SMS",
};

export function HistorySubpageHeader({
  activeView,
  title,
  subtitle,
  loading,
  onNavigate,
  onRefresh,
}: HistorySubpageHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumb
          items={[
            { label: "History", onClick: () => onNavigate("LANDING") },
            { label: CRUMB_LABELS[activeView] },
          ]}
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div>
        <h1 className="text-[26px] font-bold text-[#111827]">{title}</h1>
        <p className="m-0 text-sm text-[#6B7280]">{subtitle}</p>
      </div>
    </header>
  );
}
