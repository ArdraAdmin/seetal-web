"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import {
  ArrowLeftRight,
  CalendarDays,
  ClipboardList,
  Clock,
  Banknote,
  Building2,
  Folders,
  Image as ImageIcon,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Menu,
  Package,
  PackageCheck,
  PackageX,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  TrendingUp,
  UserCircle,
  UserSquare,
  Warehouse,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { SidebarCountBadge } from "./SidebarCountBadge";
import { useAuth } from "./AuthProvider";
import { usePendingTaskCount } from "./usePendingTaskCount";
import {
  onSelectedSalesCompanyChange,
  salesWorkspaceDisplayName,
} from "@/lib/sales-selected-company";
import {
  SALES_EXTRA_MODULES,
  salesExtraModuleHref,
  salesHasExtraModule,
} from "@/lib/sales-extra-modules";

type NavIcon = ComponentType<{ className?: string; strokeWidth?: number }>;

const EXTRA_ICONS: Record<string, NavIcon> = {
  dashboard: LayoutDashboard,
  "drivers-vehicles": Truck,
  "my-company": Building2,
  stores: Store,
  inventory: Package,
  catalog: ImageIcon,
  "stock-transfer": ArrowLeftRight,
  approvals: ShieldCheck,
  attendance: Clock,
  hr: UserSquare,
  "driver-deliveries": Truck,
  "sales-lost": PackageX,
  grv: RotateCcw,
  categories: Folders,
  payments: Banknote,
  warehouse: Warehouse,
  settings: Settings,
};

const EXTRA_NAV: { href: string; label: string; icon: NavIcon; moduleId: string }[] =
  SALES_EXTRA_MODULES.flatMap((module) => {
    const href = salesExtraModuleHref(module.id);
    if (!href) return [];
    return [{
      href,
      label: module.label,
      icon: EXTRA_ICONS[module.id] || LayoutDashboard,
      moduleId: module.id,
    }];
  });

const NAV: { href: string; label: string; icon: NavIcon }[] = [
  { href: "/sales/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/sales", label: "Stores", icon: Store },
  { href: "/sales/pending", label: "Pending orders", icon: ClipboardList },
  { href: "/sales/confirmed", label: "Confirmed orders", icon: PackageCheck },
  { href: "/sales/performance", label: "Performance", icon: TrendingUp },
  { href: "/sales/attendance", label: "Attendance", icon: Clock },
  { href: "/sales/leave", label: "Leave", icon: CalendarDays },
  { href: "/sales/tasks", label: "Tasks", icon: ListTodo },
  { href: "/sales/account", label: "My account", icon: UserCircle },
  { href: "/sales/settings", label: "Settings", icon: Settings },
];

function salesNav(
  attendanceLocked: boolean,
  extraModules: readonly string[] | undefined,
) {
  const extras = EXTRA_NAV.filter((item) =>
    salesHasExtraModule({ extraModules }, item.moduleId),
  );
  if (attendanceLocked) {
    return [...NAV.filter((item) => item.href === "/sales/attendance"), ...extras];
  }
  const accountAt = NAV.findIndex((item) => item.href === "/sales/account");
  if (accountAt < 0) return [...NAV, ...extras];
  return [...NAV.slice(0, accountAt), ...extras, ...NAV.slice(accountAt)];
}

const COLLAPSE_KEY = "stl_sales_sidebar_collapsed";

export function SalesShell({
  children,
  attendanceLocked = false,
}: {
  children: React.ReactNode;
  /** When true, only Attendance and granted extra modules are available until check-in. */
  attendanceLocked?: boolean;
}) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [collapseReady, setCollapseReady] = useState(false);
  const [companyLabel, setCompanyLabel] = useState("");

  const navItems = salesNav(attendanceLocked, user?.extraModules);
  const showTasks = navItems.some((item) => item.href === "/sales/tasks");
  const pendingTasks = usePendingTaskCount(showTasks);

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    setCollapseReady(true);
  }, []);

  useEffect(() => {
    function refresh() {
      setCompanyLabel(salesWorkspaceDisplayName());
    }
    refresh();
    return onSelectedSalesCompanyChange(refresh);
  }, []);

  useEffect(() => {
    if (!collapseReady) return;
    localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed, collapseReady]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle("nav-open", mobileOpen);
    return () => document.body.classList.remove("nav-open");
  }, [mobileOpen]);

  const initials = (user?.name || "S")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="min-h-dvh bg-background">
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-brand text-black shadow-sm transition-[width,transform] duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 ${collapsed ? "lg:w-[4.5rem]" : "lg:w-64"} w-64`}
      >
        <div
          className={`flex shrink-0 items-center gap-2 border-b border-black/10 ${
            collapsed ? "justify-center px-2 py-4" : "px-4 py-4"
          }`}
        >
          <BrandLogo size="sm" className={collapsed ? "lg:!h-9 lg:!w-9" : ""} />
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <h1 className="text-base font-semibold tracking-tight text-black">
              Seetal web
            </h1>
            {companyLabel ? (
              <p className="truncate text-xs font-medium text-black/70">
                {companyLabel}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            className="ml-auto rounded-lg p-1 text-black hover:bg-white/50 lg:hidden"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const active =
                item.href === "/sales"
                  ? pathname === "/sales" || pathname.startsWith("/sales/stores")
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              const waiting = item.href === "/sales/tasks" ? pendingTasks : 0;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={
                      waiting > 0 ? `${item.label}, ${waiting} pending` : item.label
                    }
                    aria-label={
                      waiting > 0 ? `${item.label}, ${waiting} pending` : undefined
                    }
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-black transition ${
                      collapsed ? "lg:justify-center lg:px-2" : ""
                    } ${active ? "bg-white shadow-sm" : "hover:bg-white/50"}`}
                  >
                    <span className="relative inline-flex shrink-0">
                      <Icon className="h-4 w-4 shrink-0 text-black" strokeWidth={1.75} />
                      <SidebarCountBadge
                        count={waiting}
                        placement="icon"
                        collapsed={collapsed}
                      />
                    </span>
                    <span className={collapsed ? "lg:hidden" : undefined}>
                      {item.label}
                    </span>
                    <SidebarCountBadge
                      count={waiting}
                      placement="inline"
                      collapsed={collapsed}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div
          className={`shrink-0 space-y-3 border-t border-black/10 ${
            collapsed ? "px-2 py-3" : "px-3 py-4"
          }`}
        >
          {attendanceLocked ? null : (
            <Link
              href="/sales/company"
              title="Switch company"
              onClick={() => setMobileOpen(false)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-black hover:bg-white/50 ${
                collapsed ? "lg:justify-center lg:px-2" : ""
              } ${pathname === "/sales/company" ? "bg-white/70" : ""}`}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className={collapsed ? "lg:hidden" : undefined}>
                Switch company
              </span>
            </Link>
          )}
          {attendanceLocked ? (
            <div
              className={`flex items-center gap-2.5 rounded-xl px-2 py-1 ${
                collapsed ? "lg:justify-center" : ""
              }`}
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-black">
                {initials || "S"}
              </span>
              <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                <p className="truncate text-sm font-semibold text-black">
                  {user?.name || "Sales"}
                </p>
                <p className="truncate text-xs text-black/80">{user?.email}</p>
              </div>
            </div>
          ) : (
            <Link
              href="/sales/settings"
              title="Settings"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 rounded-xl px-2 py-1 ${
                collapsed ? "lg:justify-center" : ""
              } ${
                pathname.startsWith("/sales/settings")
                  ? "bg-white/70"
                  : "hover:bg-white/40"
              }`}
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-black">
                {initials || "S"}
              </span>
              <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                <p className="truncate text-sm font-semibold text-black">
                  {user?.name || "Sales"}
                </p>
                <p className="truncate text-xs text-black/80">{user?.email}</p>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className={`flex w-full items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-[13.5px] font-medium text-black hover:bg-white/90 ${
              collapsed ? "lg:justify-center lg:px-2" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className={collapsed ? "lg:hidden" : undefined}>Sign out</span>
          </button>
        </div>
        <button
          type="button"
          className="absolute top-5 -right-3 hidden h-7 w-7 items-center justify-center rounded-full border border-line bg-white text-black shadow-sm hover:bg-[#f7f5f0] lg:inline-flex"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
      </aside>

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <div
        className={`flex min-h-dvh flex-col transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[6.5rem]" : "lg:pl-[18rem]"
        }`}
      >
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <button
            type="button"
            className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-white text-black lg:hidden"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
          {children}
        </main>
      </div>
    </div>
  );
}
