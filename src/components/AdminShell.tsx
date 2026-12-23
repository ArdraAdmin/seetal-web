"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import {
  ArrowLeftRight,
  Banknote,
  Building2,
  CalendarDays,
  ChevronDown,
  Fingerprint,
  Folders,
  PackageX,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MapPinned,
  Menu,
  Image as ImageIcon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  UserSquare,
  UserPlus,
  Warehouse,
  ScrollText,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { SidebarCountBadge } from "./SidebarCountBadge";
import { useAuth } from "./AuthProvider";
import { usePendingTaskCount } from "./usePendingTaskCount";
import { getApprovalQueue } from "@/lib/api";
import { userCanApprove } from "@/lib/approval-access";
import {
  APPROVALS_CHANGED_EVENT,
  pendingApprovalCount,
} from "@/lib/approval";
import {
  canAccessEnvironment,
  isSuperAdmin,
  isSuperAdminEmail,
  isTrackingAdmin,
} from "@/lib/auth";
import { companyKeysWithModule, portalFieldVisible, sellingModuleVisible } from "@/lib/custom-users";
import { salesFieldOn, salesHasExtraModule } from "@/lib/sales-extra-modules";
import { canSeeBiometricDevices } from "@/lib/shmp-permissions";
import { categoryCompanyHref } from "@/lib/categories";
import {
  INVENTORY_COMPANY_KEYS,
  inventoryCompanyHref,
  inventoryCompanyLabel,
  type InventoryCompanyKey,
} from "@/lib/inventory-companies";
import { navItemActive } from "@/lib/nav-active";
import {
  isSettingsNavHref,
  isTrackingUnlocked,
  onTrackingUnlockChange,
  registerTrackingSettingsClick,
} from "@/lib/tracking-unlock";

type NavIcon = ComponentType<{ className?: string; strokeWidth?: number }>;

type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  match?: string[];
  moduleId?: string;
  /** Hidden unless this field of moduleId is granted. */
  fieldId?: string;
  /** Selling company this inventory link belongs to. */
  companyKey?: InventoryCompanyKey;
  superAdminOnly?: boolean;
  /** Tracking — super admins only, after 5 Settings clicks. */
  trackingOnly?: boolean;
  /** Super admins who own module permissions. */
  lavOnly?: boolean;
  /** Activity log — the two super-admin emails only. */
  activityLogOnly?: boolean;
  /** Hidden from custom users. Full admins only. */
  fullAdminOnly?: boolean;
};

type NavGroup = {
  id: string;
  label: string;
  icon: NavIcon;
  href: string;
  match?: string[];
  moduleId?: string;
  children: NavItem[];
  /** False when the user may see children but not the HR home page. */
  parentLinkVisible?: boolean;
};

type NavEntry =
  | { kind: "link"; item: NavItem }
  | { kind: "group"; group: NavGroup };

const HR_CHILDREN: NavItem[] = [
  {
    href: "/admin/attendance",
    label: "Attendance",
    icon: CalendarDays,
    moduleId: "attendance",
  },
  {
    href: "/admin/hr/payroll",
    label: "Payroll",
    icon: Banknote,
    moduleId: "hr",
    fieldId: "salary",
  },
  {
    href: "/admin/biometric",
    label: "Biometric devices",
    icon: Fingerprint,
    moduleId: "attendance",
  },
];

const INVENTORY_CHILDREN: NavItem[] = INVENTORY_COMPANY_KEYS.map((key) => ({
  href: inventoryCompanyHref(key),
  label: inventoryCompanyLabel(key),
  icon: Package,
  moduleId: "inventory",
  companyKey: key,
}));

const CATEGORY_CHILDREN: NavItem[] = INVENTORY_COMPANY_KEYS.map((key) => ({
  href: categoryCompanyHref(key),
  label: inventoryCompanyLabel(key),
  icon: Folders,
  moduleId: "categories",
  companyKey: key,
}));

const NAV: NavEntry[] = [
  { kind: "link", item: { href: "/admin", label: "KPI dashboard", icon: LayoutDashboard, moduleId: "dashboard" } },
  { kind: "link", item: { href: "/admin/tasks", label: "Tasks", icon: ListTodo, moduleId: "tasks" } },
  {
    kind: "link",
    item: {
      href: "/admin/drivers-vehicles",
      label: "Drivers & vehicles",
      icon: Truck,
      moduleId: "drivers-vehicles",
      match: ["/admin/drivers-vehicles", "/admin/drivers", "/admin/vehicles"],
    },
  },
  {
    kind: "link",
    item: {
      href: "/admin/company",
      label: "My company",
      icon: Building2,
      moduleId: "my-company",
    },
  },
  { kind: "link", item: { href: "/admin/stores", label: "Stores", icon: Store, moduleId: "stores" } },
  {
    kind: "group",
    group: {
      id: "inventory",
      label: "Inventory",
      icon: Package,
      href: "/admin/inventory",
      moduleId: "inventory",
      children: INVENTORY_CHILDREN,
    },
  },
  { kind: "link", item: { href: "/admin/catalog", label: "Catalog", icon: ImageIcon, moduleId: "catalog" } },
  {
    kind: "link",
    item: {
      href: "/admin/stock-transfer",
      label: "Stock transfer",
      icon: ArrowLeftRight,
      moduleId: "stock-transfer",
    },
  },
  { kind: "link", item: { href: "/admin/approvals", label: "Approvals", icon: ShieldCheck, moduleId: "approvals" } },
  {
    kind: "group",
    group: {
      id: "hr",
      label: "HR",
      icon: UserSquare,
      href: "/admin/hr",
      moduleId: "hr",
      children: HR_CHILDREN,
    },
  },
  {
    kind: "link",
    item: {
      href: "/admin/sales-map",
      label: "Sales map",
      icon: MapPinned,
      trackingOnly: true,
    },
  },
  {
    kind: "link",
    item: {
      href: "/admin/driver-deliveries",
      label: "Driver deliveries",
      icon: Truck,
      moduleId: "driver-deliveries",
    },
  },
  { kind: "link", item: { href: "/admin/sales-lost", label: "Sales lost", icon: PackageX, moduleId: "sales-lost" } },
  {
    kind: "link",
    item: {
      href: "/admin/users",
      label: "User management",
      icon: UserPlus,
      match: ["/admin/users"],
      fullAdminOnly: true,
    },
  },
  {
    kind: "link",
    item: {
      href: "/admin/activity-log",
      label: "Activity log",
      icon: ScrollText,
      match: ["/admin/activity-log"],
      activityLogOnly: true,
    },
  },
  { kind: "link", item: { href: "/admin/grv", label: "GRV management", icon: RotateCcw, moduleId: "grv" } },
  {
    kind: "group",
    group: {
      id: "categories",
      label: "Categories",
      icon: Folders,
      href: "/admin/categories",
      moduleId: "categories",
      children: CATEGORY_CHILDREN,
    },
  },
  { kind: "link", item: { href: "/admin/payments", label: "Payments", icon: Banknote, moduleId: "payments" } },
  { kind: "link", item: { href: "/admin/warehouse", label: "Warehouse", icon: Warehouse, moduleId: "warehouse" } },
  { kind: "link", item: { href: "/admin/settings", label: "Settings", icon: Settings, moduleId: "settings" } },
];

function navTargetsForActive(entries: NavEntry[]): NavItem[] {
  const items: NavItem[] = [];
  for (const entry of entries) {
    if (entry.kind === "link") {
      items.push(entry.item);
      continue;
    }
    if (entry.group.parentLinkVisible !== false) {
      items.push({
        href: entry.group.href,
        label: entry.group.label,
        icon: entry.group.icon,
        match: entry.group.match,
        moduleId: entry.group.moduleId,
      });
    }
    items.push(...entry.group.children);
  }
  return items;
}

function pathInNavGroup(pathname: string, group: NavGroup) {
  const prefixes = [
    group.href,
    ...(group.match ?? []),
    ...group.children.flatMap((child) => child.match ?? [child.href]),
  ];
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

const COLLAPSE_KEY = "stl_sidebar_collapsed";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, logout, clearSelectedEnvironment } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [collapseReady, setCollapseReady] = useState(false);
  const [trackingUnlocked, setTrackingUnlocked] = useState(false);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [dismissedGroup, setDismissedGroup] = useState<{
    id: string;
    path: string;
  } | null>(null);

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    setCollapseReady(true);
  }, []);

  useEffect(() => {
    setTrackingUnlocked(isTrackingUnlocked());
    return onTrackingUnlockChange(() => {
      setTrackingUnlocked(isTrackingUnlocked());
    });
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

  const initials = (user?.name || "A")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const isOwnerAdmin = isSuperAdminEmail(user?.email);
  const canSeeTracking = isTrackingAdmin(user) && trackingUnlocked;

  function itemVisible(item: NavItem) {
    if (user?.role === "Sales") {
      if (
        item.fullAdminOnly ||
        item.trackingOnly ||
        item.superAdminOnly ||
        item.lavOnly ||
        item.activityLogOnly ||
        !item.moduleId ||
        !salesHasExtraModule(user, item.moduleId)
      ) {
        return false;
      }
      if (item.fieldId && !salesFieldOn(user.extraModules, item.moduleId, item.fieldId)) {
        return false;
      }
      return true;
    }
    if (item.href === "/admin/biometric") return canSeeBiometricDevices(user);
    if (user?.customAccess) {
      if (!item.moduleId || !sellingModuleVisible(user.customAccess, item.moduleId)) {
        return false;
      }
      if (
        item.fieldId &&
        !portalFieldVisible(user.customAccess, "selling", item.moduleId, item.fieldId)
      ) {
        return false;
      }
      if (
        item.companyKey &&
        !companyKeysWithModule(user.customAccess, item.moduleId).includes(item.companyKey)
      ) {
        return false;
      }
      return true;
    }
    if (item.trackingOnly) return canSeeTracking;
    if (item.superAdminOnly) return isSuperAdmin(user);
    if (item.lavOnly) return isOwnerAdmin;
    if (item.activityLogOnly) return isOwnerAdmin;
    return true;
  }

  const navEntries = NAV.flatMap((entry): NavEntry[] => {
    if (entry.kind === "link") {
      return itemVisible(entry.item) ? [entry] : [];
    }
    const children = entry.group.children.filter(itemVisible);
    const parentVisible = itemVisible({
      href: entry.group.href,
      label: entry.group.label,
      icon: entry.group.icon,
      match: entry.group.match,
      moduleId: entry.group.moduleId,
    });
    if (!parentVisible && children.length === 0) return [];
    return [
      {
        kind: "group",
        group: {
          ...entry.group,
          children,
          parentLinkVisible: parentVisible,
        },
      },
    ];
  });
  const navItems = navTargetsForActive(navEntries);
  const showApprovals = navItems.some((item) => item.href === "/admin/approvals");
  const showTasks = navItems.some((item) => item.href === "/admin/tasks");
  const pendingTasks = usePendingTaskCount(showTasks, "stl");
  const showSettings =
    !user?.customAccess || sellingModuleVisible(user.customAccess, "settings");

  const countOrderApprovals = userCanApprove(user, "orders", "selling");

  useEffect(() => {
    if (!showApprovals || !countOrderApprovals) {
      setPendingApprovals(0);
      return;
    }
    let cancelled = false;

    async function refresh() {
      if (document.visibilityState === "hidden") return;
      try {
        const orders = await getApprovalQueue();
        if (!cancelled) setPendingApprovals(pendingApprovalCount(orders));
      } catch {
        // Keep the last count so a failed refresh does not hide a known queue.
      }
    }

    function onChanged(event: Event) {
      const count = (event as CustomEvent<{ count?: number }>).detail?.count;
      if (typeof count === "number") {
        setPendingApprovals(count);
        return;
      }
      void refresh();
    }

    function onVisible() {
      if (document.visibilityState === "visible") void refresh();
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    window.addEventListener(APPROVALS_CHANGED_EVENT, onChanged);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(APPROVALS_CHANGED_EVENT, onChanged);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [countOrderApprovals, showApprovals]);

  function onSettingsNavClick() {
    if (isTrackingAdmin(user)) {
      registerTrackingSettingsClick();
    }
    setMobileOpen(false);
  }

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
          <BrandLogo
            size="sm"
            className={collapsed ? "lg:!h-9 lg:!w-9" : ""}
          />
          <h1
            className={`min-w-0 text-base font-semibold tracking-tight text-black ${
              collapsed ? "lg:hidden" : ""
            }`}
          >
            Seetal web
          </h1>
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
            {user?.role === "Sales" ? (
              <li>
                <Link
                  href="/sales"
                  title="Sales tools"
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-black hover:bg-white/50 ${
                    collapsed ? "lg:justify-center lg:px-2" : ""
                  }`}
                >
                  <Store className="h-4 w-4 shrink-0 text-black" strokeWidth={1.75} />
                  <span className={collapsed ? "lg:hidden" : undefined}>Sales tools</span>
                </Link>
              </li>
            ) : null}
            {navEntries.map((entry) => {
              if (entry.kind === "link") {
                const item = entry.item;
                const active = navItemActive(item, pathname, navItems, "/admin");
                const Icon = item.icon;
                const waiting =
                  item.href === "/admin/approvals"
                    ? pendingApprovals
                    : item.href === "/admin/tasks"
                      ? pendingTasks
                      : 0;
                const waitingWord =
                  item.href === "/admin/tasks" ? "pending" : "waiting";
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={
                        waiting > 0
                          ? `${item.label}, ${waiting} ${waitingWord}`
                          : item.label
                      }
                      aria-label={
                        waiting > 0
                          ? `${item.label}, ${waiting} ${waitingWord}`
                          : undefined
                      }
                      onClick={() => {
                        if (isSettingsNavHref(item.href)) {
                          onSettingsNavClick();
                        } else {
                          setMobileOpen(false);
                        }
                      }}
                      className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13.5px] font-medium text-black transition ${
                        collapsed ? "lg:justify-center lg:px-2" : ""
                      } ${
                        active ? "bg-white shadow-sm" : "hover:bg-white/50"
                      }`}
                    >
                      <span className="relative inline-flex shrink-0">
                        <Icon
                          className="h-4 w-4 shrink-0 text-black"
                          strokeWidth={1.75}
                        />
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
              }

              const group = entry.group;
              const GroupIcon = group.icon;
              const parentLinkVisible = group.parentLinkVisible !== false;
              const groupActive = parentLinkVisible
                ? navItemActive(
                    {
                      href: group.href,
                      match: group.match,
                    },
                    pathname,
                    navItems,
                    "/admin",
                  )
                : false;
              const inSection = pathInNavGroup(pathname, group);
              const groupDismissed =
                dismissedGroup?.id === group.id && dismissedGroup.path === pathname;
              const showChildren =
                !groupDismissed &&
                (openGroups[group.id] || inSection) &&
                group.children.length > 0 &&
                (!collapsed || mobileOpen);
              const headerClass = `flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 ${
                collapsed ? "lg:justify-center lg:px-2" : ""
              }`;

              function toggleGroup() {
                if (showChildren) {
                  setOpenGroups((current) => ({ ...current, [group.id]: false }));
                  setDismissedGroup({ id: group.id, path: pathname });
                  return;
                }
                setDismissedGroup((current) =>
                  current?.id === group.id ? null : current,
                );
                setOpenGroups((current) => ({ ...current, [group.id]: true }));
              }

              return (
                <li key={group.id}>
                  <div
                    className={`flex items-center rounded-xl text-[13.5px] font-medium text-black transition ${
                      groupActive || inSection
                        ? "bg-white/70 shadow-sm"
                        : "hover:bg-white/50"
                    } ${collapsed ? "lg:justify-center" : ""}`}
                  >
                    {parentLinkVisible ? (
                      <Link
                        href={group.href}
                        title={group.label}
                        onClick={() => {
                          setDismissedGroup((current) =>
                            current?.id === group.id ? null : current,
                          );
                          setOpenGroups((current) => ({ ...current, [group.id]: true }));
                          setMobileOpen(false);
                        }}
                        className={headerClass}
                      >
                        <GroupIcon
                          className="h-4 w-4 shrink-0 text-black"
                          strokeWidth={1.75}
                        />
                        <span className={collapsed ? "lg:hidden" : undefined}>
                          {group.label}
                        </span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        title={group.label}
                        onClick={toggleGroup}
                        className={headerClass}
                      >
                        <GroupIcon
                          className="h-4 w-4 shrink-0 text-black"
                          strokeWidth={1.75}
                        />
                        <span className={collapsed ? "lg:hidden" : undefined}>
                          {group.label}
                        </span>
                      </button>
                    )}
                    {group.children.length > 0 ? (
                      <button
                        type="button"
                        aria-label={
                          showChildren
                            ? `Collapse ${group.label}`
                            : `Expand ${group.label}`
                        }
                        aria-expanded={showChildren}
                        className={`mr-1 rounded-lg p-1.5 hover:bg-white/60 ${
                          collapsed ? "lg:hidden" : ""
                        }`}
                        onClick={toggleGroup}
                      >
                        <ChevronDown
                          className={`h-4 w-4 text-black transition-transform ${
                            showChildren ? "rotate-0" : "-rotate-90"
                          }`}
                          strokeWidth={1.75}
                        />
                      </button>
                    ) : null}
                  </div>
                  {showChildren ? (
                    <ul className="mt-1 space-y-1 border-l border-black/15 ml-4 pl-2">
                      {group.children.map((child) => {
                        const childActive = navItemActive(
                          child,
                          pathname,
                          navItems,
                          "/admin",
                        );
                        const ChildIcon = child.icon;
                        return (
                          <li key={child.href}>
                            <Link
                              href={child.href}
                              title={child.label}
                              onClick={() => setMobileOpen(false)}
                              className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-black transition ${
                                childActive
                                  ? "bg-white shadow-sm"
                                  : "hover:bg-white/50"
                              }`}
                            >
                              <ChildIcon
                                className="h-3.5 w-3.5 shrink-0 text-black"
                                strokeWidth={1.75}
                              />
                              <span>{child.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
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
          {showSettings ? (
          <Link
            href="/admin/settings"
            title="Settings"
            onClick={onSettingsNavClick}
            className={`flex items-center gap-2.5 rounded-xl px-2 py-1 ${
              collapsed ? "lg:justify-center" : ""
            } ${
              pathname.startsWith("/admin/settings")
                ? "bg-white/70"
                : "hover:bg-white/40"
            }`}
          >
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-black">
              {initials || "A"}
            </span>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <p className="truncate text-sm font-semibold text-black">
                {user?.name || "Administrator"}
              </p>
              <p className="truncate text-xs text-black/80">{user?.email}</p>
            </div>
          </Link>
          ) : (
            <div
              className={`flex items-center gap-2.5 rounded-xl px-2 py-1 ${
                collapsed ? "lg:justify-center" : ""
              }`}
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-black">
                {initials || "A"}
              </span>
              <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
                <p className="truncate text-sm font-semibold text-black">
                  {user?.name || "Administrator"}
                </p>
                <p className="truncate text-xs text-black/80">{user?.email}</p>
              </div>
            </div>
          )}
          {canAccessEnvironment(user, "shmp") ? (
            <button
              type="button"
              onClick={() => clearSelectedEnvironment()}
              title="Switch environment"
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-black hover:bg-white/50 ${
                collapsed ? "lg:justify-center lg:px-2" : ""
              }`}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span className={collapsed ? "lg:hidden" : undefined}>
                Switch Seetal / SHMP
              </span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className={`flex w-full items-center gap-2.5 rounded-xl bg-white px-3 py-2.5 text-[13.5px] font-medium text-black hover:bg-white/90 ${
              collapsed ? "lg:justify-center lg:px-2" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className={collapsed ? "lg:hidden" : undefined}>
              Sign out
            </span>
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
