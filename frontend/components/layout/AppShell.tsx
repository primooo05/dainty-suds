import { useState } from "react";
import type { Session } from "../../bindings";
import {
  canViewModule,
  getDefaultModule,
  getModulePermission,
  type ModuleKey,
} from "../../features/auth/rbac";
import { AccountsTab } from "../../features/settings/AccountsTab";

interface NavItem {
  key: ModuleKey;
  label: string;
  phase: string;
}

const NAV_ITEMS: NavItem[] = [
  { key: "DASHBOARD", label: "Dashboard", phase: "Phase 4 — Dashboard" },
  { key: "CASHIER", label: "Cashier", phase: "Phase 3 — Core POS" },
  { key: "CUSTOMERS", label: "Customers", phase: "Phase 2 — Master Data" },
  { key: "TRACKING", label: "Tracking", phase: "Phase 3 — Core POS" },
  { key: "INVENTORY", label: "Inventory", phase: "Phase 2 — Master Data" },
  { key: "HISTORY", label: "History", phase: "Phase 4 — History" },
  { key: "SETTINGS", label: "Settings", phase: "Phase 1 — Accounts" },
];

interface AppShellProps {
  session: Session;
  dbStatus: string;
  onLogout: () => void;
}

export function AppShell({ session, dbStatus, onLogout }: AppShellProps) {
  const visibleItems = NAV_ITEMS.filter((item) =>
    canViewModule(session.role, item.key),
  );
  const [active, setActive] = useState<ModuleKey>(() =>
    getDefaultModule(session.role),
  );

  const activeItem = NAV_ITEMS.find((item) => item.key === active);
  const permission = getModulePermission(session.role, active);

  const handleNavigate = (module: ModuleKey) => {
    if (!canViewModule(session.role, module)) return;
    setActive(module);
  };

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
              onClick={() => handleNavigate(item.key)}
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
        {!permission.canView ? (
          <section
            className="bg-white border border-[#fecaca] rounded-[14px] p-6"
            role="alert"
          >
            <h2 className="text-[#991b1b]">Access Restricted</h2>
            <p className="m-0 text-[#54657e] text-sm">
              Your role ({session.role}) does not have permission to view this
              module.
            </p>
          </section>
        ) : active === "SETTINGS" ? (
          <AccountsTab session={session} />
        ) : (
          <section className="bg-white border border-[#d9e2ef] rounded-[14px] p-6">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h2>{activeItem?.label}</h2>
                <p className="m-0 text-[#54657e] text-sm">
                  {activeItem?.phase} — UI mockup ready for implementation.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {permission.canView && (
                  <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#e3f1ff] text-[#1055a1]">
                    View
                  </span>
                )}
                {permission.canEdit && (
                  <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#dcfce7] text-[#166534]">
                    Edit
                  </span>
                )}
                {permission.canDelete && (
                  <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#fce7ec] text-[#a94d66]">
                    Delete
                  </span>
                )}
              </div>
            </div>
            <p className="m-0 text-[#54657e] text-sm">
              Signed in as <strong>{session.role}</strong>. Backend RBAC remains
              authoritative for all IPC commands.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
