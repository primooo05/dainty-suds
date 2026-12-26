import {
  Activity,
  ArrowLeft,
  Banknote,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui";
import type { HistoryView } from "./useHistory";

interface HistorySubpageHeaderProps {
  activeView: Exclude<HistoryView, "LANDING">;
  title: string;
  subtitle: string;
  loading: boolean;
  onNavigate: (view: HistoryView) => void;
  onRefresh: () => void;
}

const OTHER_PAGES: {
  view: Exclude<HistoryView, "LANDING">;
  label: string;
  icon: typeof Activity;
}[] = [
  { view: "ACTIVITY", label: "Activity", icon: Activity },
  { view: "TRANSACTIONS", label: "Transaction", icon: Banknote },
  { view: "SMS", label: "Sent Messages", icon: MessageSquare },
];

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
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate("LANDING")}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to History
          </Button>
          <span className="text-xs text-[#9CA3AF] font-semibold uppercase px-1">
            Other pages:
          </span>
          {OTHER_PAGES.filter((p) => p.view !== activeView).map((p) => {
            const Icon = p.icon;
            return (
              <Button
                key={p.view}
                variant="secondary"
                size="sm"
                onClick={() => onNavigate(p.view)}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {p.label}
              </Button>
            );
          })}
        </div>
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
