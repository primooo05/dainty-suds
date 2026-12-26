import {
  Calculator,
  ChartColumn,
  History,
  LogOut,
  type LucideIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Users,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import logoClient from "@/assets/LogoClient.png";
import type { Session } from "../../bindings";
import {
  canViewModule,
  getDefaultModule,
  getModulePermission,
  type ModuleKey,
} from "../../features/auth/rbac";
import { CashierPage } from "../../features/cashier/CashierPage";
import { CustomersPage } from "../../features/customers/CustomersPage";
import { DashboardPage } from "../../features/dashboard/DashboardPage";
import { HistoryPage } from "../../features/history/HistoryPage";
import { InventoryPage } from "../../features/inventory/InventoryPage";
import { OrderTrackerPage } from "../../features/order-tracker/OrderTrackerPage";
import { AccountsTab } from "../../features/settings/AccountsTab";
import { cn } from "../../lib/utils";
import { Badge, Card } from "../ui";

interface NavItem {
  key: ModuleKey;
  label: string;
  phase: string;
  icon: LucideIcon;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Monitor",
    items: [
      {
        key: "DASHBOARD",
        label: "Dashboard",
        phase: "Phase 4 — Dashboard",
        icon: ChartColumn,
      },
      {
        key: "INVENTORY",
        label: "Inventory",
        phase: "Phase 2 — Master Data",
        icon: ShoppingBasket,
      },
      {
        key: "CUSTOMERS",
        label: "Customer",
        phase: "Phase 2 — Master Data",
        icon: Users,
      },
      {
        key: "TRACKING",
        label: "Order Tracker",
        phase: "Phase 3 — Core POS",
        icon: ShoppingCart,
      },
      {
        key: "HISTORY",
        label: "History Logs",
        phase: "Phase 4 — History",
        icon: History,
      },
    ],
  },
  {
    title: "Service Request",
    items: [
      {
        key: "CASHIER",
        label: "Cashier",
        phase: "Phase 3 — Core POS",
        icon: Calculator,
      },
    ],
  },
  {
    title: "Account",
    items: [
      {
        key: "SETTINGS",
        label: "Settings",
        phase: "Phase 1 — Accounts",
        icon: Settings,
      },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) => section.items);

interface ModuleRenderContext {
  session: Session;
  onNavigate: (module: ModuleKey) => void;
}

const MODULE_VIEWS: Partial<
  Record<ModuleKey, (ctx: ModuleRenderContext) => ReactNode>
> = {
  DASHBOARD: ({ onNavigate }) => (
    <DashboardPage
      onNavigateInventory={() => onNavigate("INVENTORY")}
      onNavigateCustomers={() => onNavigate("CUSTOMERS")}
    />
  ),
  HISTORY: () => <HistoryPage />,
  SETTINGS: ({ session }) => <AccountsTab session={session} />,
  INVENTORY: () => <InventoryPage />,
  CUSTOMERS: ({ session }) => <CustomersPage session={session} />,
  CASHIER: ({ session, onNavigate }) => (
    <CashierPage
      session={session}
      onNavigateTracker={() => onNavigate("TRACKING")}
    />
  ),
  TRACKING: ({ session }) => <OrderTrackerPage session={session} />,
};

interface AppShellProps {
  session: Session;
  dbStatus: string;
  onLogout: () => void;
}

export function AppShell({ session, dbStatus, onLogout }: AppShellProps) {
  const [expanded, setExpanded] = useState(true);
  const [active, setActive] = useState<ModuleKey>(() =>
    getDefaultModule(session.role),
  );

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      canViewModule(session.role, item.key),
    ),
  })).filter((section) => section.items.length > 0);

  const activeItem = ALL_NAV_ITEMS.find((item) => item.key === active);
  const permission = getModulePermission(session.role, active);

  const handleNavigate = (module: ModuleKey) => {
    if (!canViewModule(session.role, module)) return;
    setActive(module);
  };

  const activeView = MODULE_VIEWS[active];

  return (
    <div className="flex min-h-screen bg-[#f4f7fb]">
      <aside
        className={cn(
          "bg-white border border-l-0 border-[#f3a0ad] rounded-r-[30px] shadow-[5px_3px_15px_rgba(0,0,0,0.09)] flex flex-col shrink-0 transition-[width] duration-300 ease-in-out",
          expanded ? "w-[256px]" : "w-[76px]",
        )}
      >
        <div
          className={cn(
            "flex items-center border-b border-[#E5E7EB] h-[84px] shrink-0",
            expanded ? "justify-between px-4" : "justify-center px-2",
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoClient}
              alt="Dainty Suds logo"
              className="w-11 h-11 object-contain shrink-0"
            />
            {expanded && (
              <span className="text-[20px] font-bold text-[#111827] truncate">
                Dainty Suds
              </span>
            )}
          </div>
          {expanded && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="appearance-none border-0 bg-transparent rounded-lg p-1.5 text-[#6B7280] cursor-pointer hover:bg-[#FCE7F3] hover:text-[#DB2777] transition-colors shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {!expanded && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="appearance-none border-0 bg-transparent rounded-lg p-2 text-[#6B7280] cursor-pointer hover:bg-[#FCE7F3] hover:text-[#DB2777] transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <nav
          className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-5"
          aria-label="Main navigation"
        >
          {visibleSections.map((section) => (
            <div key={section.title} className="flex flex-col gap-1">
              {expanded && (
                <div className="px-3 mb-1 text-[11px] font-bold uppercase tracking-[0.05em] text-[#9CA3AF]">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const isActive = active === item.key;
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={expanded ? undefined : item.label}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleNavigate(item.key)}
                    className={cn(
                      "w-full appearance-none border-0 rounded-lg py-2.5 text-sm font-medium cursor-pointer flex items-center transition-colors duration-200",
                      expanded ? "px-3 gap-3 justify-start" : "justify-center",
                      isActive
                        ? "bg-[#FCE7F3] text-[#DB2777]"
                        : "bg-transparent text-[#4B5563] hover:bg-[#FCE7F3] hover:text-[#DB2777]",
                    )}
                  >
                    <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                    {expanded && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E5E7EB] p-3 flex flex-col gap-2.5 shrink-0">
          {expanded && (
            <>
              <div className="px-2 text-xs text-[#0e7a4b] font-semibold truncate">
                {dbStatus}
              </div>
              <div className="px-2 flex items-center justify-between gap-2 text-[13px]">
                <strong className="truncate text-[#111827]">
                  {session.display_name}
                </strong>
                <Badge tone="rose" className="shrink-0">
                  {session.role}
                </Badge>
              </div>
            </>
          )}
          <button
            type="button"
            title={expanded ? undefined : "Logout"}
            aria-label="Logout"
            onClick={onLogout}
            className={cn(
              "w-full appearance-none border-0 bg-transparent rounded-lg py-2.5 text-sm font-medium text-[#DC2626] cursor-pointer flex items-center hover:bg-[#FEF2F2] transition-colors duration-200",
              expanded ? "px-3 gap-3 justify-start" : "justify-center",
            )}
          >
            <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
            {expanded && <span>Logout</span>}
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-7 overflow-y-auto">
        {!permission.canView ? (
          <Card tone="danger" role="alert">
            <h2 className="text-[#991b1b]">Access Restricted</h2>
            <p className="m-0 text-[#54657e] text-sm">
              Your role ({session.role}) does not have permission to view this
              module.
            </p>
          </Card>
        ) : activeView ? (
          activeView({ session, onNavigate: handleNavigate })
        ) : (
          <Card>
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h2>{activeItem?.label}</h2>
                <p className="m-0 text-[#54657e] text-sm">
                  {activeItem?.phase} — UI mockup ready for implementation.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {permission.canView && <Badge>View</Badge>}
                {permission.canEdit && <Badge tone="success">Edit</Badge>}
                {permission.canDelete && <Badge tone="rose">Delete</Badge>}
              </div>
            </div>
            <p className="m-0 text-[#54657e] text-sm">
              Signed in as <strong>{session.role}</strong>. Backend RBAC remains
              authoritative for all IPC commands.
            </p>
          </Card>
        )}
      </main>
    </div>
  );
}
