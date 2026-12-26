import { useState } from "react";
import type { Session } from "../../bindings";
import { AccountsTab } from "../../features/settings/AccountsTab";

type NavKey =
  | "DASHBOARD"
  | "CASHIER"
  | "CUSTOMERS"
  | "TRACKING"
  | "INVENTORY"
  | "HISTORY"
  | "SETTINGS";

interface NavItem {
  key: NavKey;
  label: string;
  adminOnly: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: "DASHBOARD", label: "Dashboard", adminOnly: true },
  { key: "CASHIER", label: "Cashier", adminOnly: false },
  { key: "CUSTOMERS", label: "Customers", adminOnly: false },
  { key: "TRACKING", label: "Tracking", adminOnly: false },
  { key: "INVENTORY", label: "Inventory", adminOnly: true },
  { key: "HISTORY", label: "History", adminOnly: true },
  { key: "SETTINGS", label: "Settings", adminOnly: true },
];

interface AppShellProps {
  session: Session;
  dbStatus: string;
  onLogout: () => void;
}

export function AppShell({ session, dbStatus, onLogout }: AppShellProps) {
  const isAdmin = session.role === "ADMIN";
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const [active, setActive] = useState<NavKey>(
    isAdmin ? "SETTINGS" : "CASHIER",
  );

  return (
    <div className="grid grid-cols-[240px_1fr] min-h-screen">
      <aside className="bg-white border-r border-[#d9e2ef] px-4 py-5 flex flex-col gap-5">
        <div className="flex flex-col gap-0.5">
          <strong>Dainty Suds</strong>
          <span className="m-0 text-[#54657e] text-sm">POS & Management</span>
        </div>

        <nav
          className="flex flex-col gap-1.5 flex-1"
          aria-label="Main navigation"
        >
          {visibleItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold text-left cursor-pointer ${
                active === item.key
                  ? "bg-[#e3f1ff] text-[#1055a1]"
                  : "bg-transparent text-[#334866] hover:not-disabled:bg-[#f0f5fb]"
              }`}
              onClick={() => setActive(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex flex-col gap-2.5 border-t border-[#e6edf5] pt-3.5">
          <div className="text-xs text-[#0e7a4b] font-semibold">{dbStatus}</div>
          <div className="flex items-center justify-between gap-2 text-[13px]">
            <strong>{session.display_name}</strong>
            <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#e3f1ff] text-[#1055a1]">
              {session.role}
            </span>
          </div>
          <button
            type="button"
            className="w-full appearance-none border-0 rounded-lg px-4 py-2.5 text-sm font-semibold bg-[#eef3f9] text-[#1c314f] cursor-pointer hover:not-disabled:bg-[#dde7f3] disabled:opacity-60 disabled:cursor-not-allowed"
            onClick={onLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main className="p-7">
        {active === "SETTINGS" && isAdmin ? (
          <AccountsTab session={session} />
        ) : (
          <section className="bg-white border border-[#d9e2ef] rounded-[14px] p-6">
            <h2>{NAV_ITEMS.find((i) => i.key === active)?.label}</h2>
            <p className="m-0 text-[#54657e] text-sm">
              This module is scheduled for a future migration phase.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
