import {
  SELLING_MODULES,
  moduleIdsOnly,
  selectedFieldIds,
  type PortalModule,
} from "./custom-users";

/**
 * Keep ids in sync with STLAPI lib/salesExtraModules.js.
 * Tasks is not an extra sales grant: every salesperson already opens My tasks.
 */
export const SALES_EXTRA_MODULES: PortalModule[] = SELLING_MODULES.filter(
  (item) => item.id !== "tasks",
);

const MODULE_IDS = new Set(SALES_EXTRA_MODULES.map((item) => item.id));

/** Sub-sections a sales grant can turn on inside a module. */
const MODULE_FIELDS: Record<string, string[]> = {
  dashboard: [
    "this-month",
    "inventory-value",
    "top-salesman",
    "sales-lost",
    "mulkiya",
    "sharjah",
    "visa",
    "passport",
    "eid",
    "insurance",
    "trade-license",
    "pending-approvals",
    "users",
    "stores",
    "warehouse-users",
    "inventory-skus",
    "monthly-sales",
    "user-mix",
    "top-products",
    "sales-by-salesman",
  ],
  inventory: ["selling-price", "quantity"],
  hr: ["salary", "passport", "eid", "visa", "insurance"],
  approvals: ["approve-stores", "approve-orders", "approve"],
};

const FIELD_NONE = "__none__";

export function sanitizeSalesExtraModules(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const modules: string[] = [];
  const tokens: string[] = [];
  for (const item of value) {
    const rawId = String(item ?? "").trim();
    const id = rawId === "dashboard:vehicle-sharjah" ? "dashboard:sharjah" : rawId;
    if (!id || seen.has(id)) continue;
    if (MODULE_IDS.has(id)) {
      seen.add(id);
      modules.push(id);
      continue;
    }
    const split = id.indexOf(":");
    if (split < 1) continue;
    const moduleId = id.slice(0, split);
    const fieldId = id.slice(split + 1);
    const allowed = MODULE_FIELDS[moduleId];
    if (!allowed) continue;
    if (fieldId !== FIELD_NONE && !allowed.includes(fieldId)) continue;
    seen.add(id);
    tokens.push(id);
  }
  const enabled = new Set(modules);
  return [
    ...modules,
    ...tokens.filter((token) => enabled.has(token.slice(0, token.indexOf(":")))),
  ];
}

export function salesModuleIds(modules: readonly string[] | null | undefined) {
  return moduleIdsOnly(sanitizeSalesExtraModules(modules));
}

export function salesHasExtraModule(
  user: { extraModules?: readonly string[] | null } | null | undefined,
  moduleId: string,
) {
  return salesModuleIds(user?.extraModules).includes(moduleId);
}

/** Missing field tokens mean every sub-section is on. */
export function salesFieldOn(
  modules: readonly string[] | null | undefined,
  moduleId: string,
  fieldId: string,
) {
  const ids = sanitizeSalesExtraModules(modules);
  if (!salesModuleIds(ids).includes(moduleId)) return false;
  const selected = selectedFieldIds(ids, moduleId);
  if (selected === null) return true;
  if (
    moduleId === "approvals" &&
    (fieldId === "approve-stores" || fieldId === "approve-orders") &&
    selected.includes("approve")
  ) {
    return true;
  }
  return selected.includes(fieldId);
}

export function salesCanReadApprovals(
  user: { role?: string; extraModules?: readonly string[] | null } | null | undefined,
) {
  if (!user) return false;
  if (user.role === "Admin") return true;
  return user.role === "Sales" && salesHasExtraModule(user, "approvals");
}

/** Admins, and sales users who can approve stores or orders. */
export function salesCanReviewApprovals(
  user: { role?: string; extraModules?: readonly string[] | null } | null | undefined,
) {
  if (!salesCanReadApprovals(user)) return false;
  if (user?.role === "Admin") return true;
  return (
    salesFieldOn(user?.extraModules, "approvals", "approve-stores") ||
    salesFieldOn(user?.extraModules, "approvals", "approve-orders")
  );
}

export function salesExtraModuleHref(moduleId: string) {
  if (moduleId === "approvals") return "/sales/approvals";
  return SALES_EXTRA_MODULES.find((item) => item.id === moduleId)?.href || "";
}

export function salesCanOpenAdminPath(
  modules: readonly string[] | null | undefined,
  pathname: string,
) {
  const enabled = new Set(salesModuleIds(modules));
  return SALES_EXTRA_MODULES.some((item) => {
    if (!enabled.has(item.id)) return false;
    const prefixes = item.match?.length ? item.match : [item.href];
    return prefixes.some((prefix) => pathMatches(pathname, prefix));
  });
}

function pathMatches(pathname: string, prefix: string) {
  if (pathname === prefix) return true;
  if (prefix === "/admin") return false;
  return pathname.startsWith(`${prefix}/`);
}

export function isSalesExtraModulePath(pathname: string) {
  return pathname === "/sales/approvals" || pathname.startsWith("/sales/approvals/");
}
