import { useState } from "react";
import { ActivityLogsView } from "./ActivityLogsView";
import { HistoryLandingView } from "./HistoryLandingView";
import { SmsLogsView } from "./SmsLogsView";
import { TransactionLogsView } from "./TransactionLogsView";
import type { HistoryView } from "./useHistory";

/**
 * 2-step History module mirroring reference `history_page.fxml`:
 * landing cards + Today's Summary, navigating into paginated subpages.
 */
export function HistoryPage() {
  const [view, setView] = useState<HistoryView>("LANDING");

  if (view === "ACTIVITY") {
    return <ActivityLogsView onNavigate={setView} />;
  }
  if (view === "TRANSACTIONS") {
    return <TransactionLogsView onNavigate={setView} />;
  }
  if (view === "SMS") {
    return <SmsLogsView onNavigate={setView} />;
  }
  return <HistoryLandingView onSelectView={setView} />;
}
