import { Activity, Banknote, MessageSquare, RefreshCw } from "lucide-react";
import { Alert, Button, Card } from "@/components/ui";
import { cn } from "@/lib/utils";
import { type HistoryView, useHistorySummary } from "./useHistory";

interface HistoryLandingViewProps {
  onSelectView: (view: Exclude<HistoryView, "LANDING">) => void;
}

interface LandingCardConfig {
  view: Exclude<HistoryView, "LANDING">;
  title: string;
  description: string;
  totalLabel: string;
  icon: typeof Activity;
  circleClass: string;
  iconColor: string;
}

export function HistoryLandingView({ onSelectView }: HistoryLandingViewProps) {
  const { summary, loading, error, refresh } = useHistorySummary();

  const cards: LandingCardConfig[] = [
    {
      view: "ACTIVITY",
      title: "Activity",
      description:
        "Track all user actions including logins, updates, and system changes",
      totalLabel: `Total Logs: ${summary.total_activities.toLocaleString()}`,
      icon: Activity,
      circleClass: "bg-[#EFF6FF]",
      iconColor: "text-[#3B82F6]",
    },
    {
      view: "TRANSACTIONS",
      title: "Transaction",
      description:
        "View payment history, order transactions, and financial records",
      totalLabel: `Total Transaction: ${summary.total_transactions.toLocaleString()}`,
      icon: Banknote,
      circleClass: "bg-[#E8F5E9]",
      iconColor: "text-[#10B981]",
    },
    {
      view: "SMS",
      title: "SMS",
      description:
        "Review all SMS notifications sent to customers about orders",
      totalLabel: `Total Messages: ${summary.total_sms.toLocaleString()}`,
      icon: MessageSquare,
      circleClass: "bg-[#F3E5F5]",
      iconColor: "text-[#8B5CF6]",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold text-[#111827]">History</h1>
          <p className="m-0 text-sm text-[#6B7280]">
            View a complete record of activities, transactions, and sent
            messages
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Refresh
        </Button>
      </header>

      {error && <Alert tone="error">{error}</Alert>}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.view}
              type="button"
              onClick={() => onSelectView(card.view)}
              className="group text-center bg-white border border-[#d9e2ef] rounded-[18px] p-6 shadow-xs cursor-pointer transition-all hover:shadow-md hover:border-[#f3a0ad] hover:-translate-y-0.5 flex flex-col items-center gap-3"
            >
              <div
                className={cn(
                  "w-20 h-20 rounded-full grid place-items-center transition-transform group-hover:scale-105",
                  card.circleClass,
                )}
              >
                <Icon
                  className={cn("w-10 h-10", card.iconColor)}
                  aria-hidden="true"
                />
              </div>
              <h2 className="text-lg font-bold text-[#111827] m-0">
                {card.title}
              </h2>
              <p className="text-xs text-[#6B7280] m-0 leading-relaxed min-h-[36px]">
                {card.description}
              </p>
              <div className="w-full border-t border-[#E5E7EB] pt-3 mt-1 text-sm font-bold text-[#111827]">
                {loading ? "Loading..." : card.totalLabel}
              </div>
            </button>
          );
        })}
      </div>

      <Card className="p-6">
        <h2 className="text-xl font-bold text-[#111827] m-0 pb-3 border-b border-[#E5E7EB]">
          Today&apos;s summary
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-5 text-center">
          <div>
            <div className="text-4xl font-bold text-[#3B82F6]">
              {loading ? "—" : summary.today_activities.toLocaleString()}
            </div>
            <div className="text-sm font-medium text-[#6B7280] mt-1">
              User Activities
            </div>
          </div>
          <div>
            <div className="text-4xl font-bold text-[#10B981]">
              {loading ? "—" : summary.today_transactions.toLocaleString()}
            </div>
            <div className="text-sm font-medium text-[#6B7280] mt-1">
              Transaction
            </div>
          </div>
          <div>
            <div className="text-4xl font-bold text-[#8B5CF6]">
              {loading ? "—" : summary.today_sms_sent.toLocaleString()}
            </div>
            <div className="text-sm font-medium text-[#6B7280] mt-1">
              Message Sent
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
