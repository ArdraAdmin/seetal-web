import type {
  CompanyDocumentGrant,
  FleetGrant,
  SellingCompanyKey,
  ShmpPermissions,
} from "./shmp-permissions";
import {
  freshCompanyDocumentGrant,
  fullCompanyDocumentGrant,
  fullFleetGrant,
  newFleetGrant,
  permissionsForEditor,
  sanitizeShmpPermissions,
  scopeAllows,
  shmpActionOn,
  shmpFieldOn,
  shmpModuleAllowed,
  shmpNavVisible,
  shmpRecordAllowed,
} from "./shmp-permissions";
import { isHoldingCompany } from "./archived-company";
import { isSuperAdminEmail } from "./super-admin-emails";

export const CUSTOM_COMPANY_KEYS = ["stl", "sarvah", "shmp", "shlaxmi"] as const;

export type CustomCompanyKey = (typeof CUSTOM_COMPANY_KEYS)[number];

export type AppSide = "stl" | "shmp";

export const CUSTOM_COMPANY_LABELS: Record<CustomCompanyKey, string> = {
  stl: "STL",
  sarvah: "Sarvah",
  shmp: "SHMP",
  shlaxmi: "SH Lakshmi",
};

export const SELLING_COMPANY_KEYS: CustomCompanyKey[] = [
  "stl",
  "sarvah",
  "shlaxmi",
];

export type PortalModule = {
  id: string;
  label: string;
  href: string;
  match?: string[];
};

export const SELLING_MODULES: PortalModule[] = [
  { id: "dashboard", label: "KPI dashboard", href: "/admin" },
  {
    id: "drivers-vehicles",
    label: "Drivers & vehicles",
    href: "/admin/drivers-vehicles",
    match: ["/admin/drivers-vehicles", "/admin/drivers", "/admin/vehicles"],
  },
  { id: "my-company", label: "My company", href: "/admin/company" },
  { id: "stores", label: "Stores", href: "/admin/stores" },
  { id: "inventory", label: "Inventory", href: "/admin/inventory" },
  { id: "catalog", label: "Catalog", href: "/admin/catalog" },
  { id: "stock-transfer", label: "Stock transfer", href: "/admin/stock-transfer" },
  { id: "approvals", label: "Approvals", href: "/admin/approvals" },
  { id: "attendance", label: "Attendance", href: "/admin/attendance" },
  { id: "hr", label: "HR", href: "/admin/hr" },
  {
    id: "driver-deliveries",
    label: "Driver deliveries",
    href: "/admin/driver-deliveries",
  },
  { id: "sales-lost", label: "Sales lost", href: "/admin/sales-lost" },
  { id: "grv", label: "GRV management", href: "/admin/grv" },
  { id: "categories", label: "Categories", href: "/admin/categories" },
  { id: "payments", label: "Payments", href: "/admin/payments" },
  { id: "warehouse", label: "Warehouse", href: "/admin/warehouse" },
  { id: "settings", label: "Settings", href: "/admin/settings" },
  { id: "tasks", label: "Tasks", href: "/admin/tasks" },
];

export const SHMP_MODULES: PortalModule[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/shmp",
    match: ["/shmp", "/shmp/monthly-sales", "/shmp/salesmen"],
  },
  {
    id: "drivers-vehicles",
    label: "Drivers & vehicles",
    href: "/shmp/drivers-vehicles",
    match: ["/shmp/drivers-vehicles", "/shmp/drivers", "/shmp/vehicles"],
  },
  { id: "my-company", label: "My company", href: "/shmp/company" },
  { id: "stores", label: "Stores", href: "/shmp/stores" },
  {
    id: "inventory",
    label: "Inventory",
    href: "/shmp/inventory",
  },
  { id: "my-products", label: "My Products", href: "/shmp/my-products" },
  { id: "catalog", label: "Catalog", href: "/shmp/catalog" },
  { id: "production", label: "Production", href: "/shmp/production" },
  { id: "rm", label: "RM Store", href: "/shmp/rm" },
  { id: "approvals", label: "Approvals", href: "/shmp/approvals" },
  { id: "hr", label: "HR", href: "/shmp/hr" },
  { id: "attendance", label: "Attendance", href: "/shmp/attendance" },
  { id: "payroll", label: "Payroll", href: "/shmp/hr/payroll" },
  { id: "orders", label: "Orders", href: "/shmp/orders" },
  { id: "delivery", label: "Delivery", href: "/shmp/delivery" },
  { id: "costing", label: "Product Costing", href: "/shmp/costing" },
  { id: "reports", label: "Reports", href: "/shmp/reports" },
  { id: "categories", label: "Categories", href: "/shmp/categories" },
  { id: "settings", label: "Settings", href: "/shmp/settings" },
  { id: "tasks", label: "Tasks", href: "/shmp/tasks" },
];

/** STL API module keys granted when a selling-side toggle is on. */
const SELLING_API_KEYS: Record<string, string[]> = {
  dashboard: ["dashboard"],
  "drivers-vehicles": ["vehicles", "drivers"],
  stores: ["stores"],
  inventory: ["inventory"],
  catalog: ["inventory"],
  "stock-transfer": ["inventory"],
  approvals: ["approvals"],
  leave: ["leave"],
  attendance: ["attendance"],
  "attendance-reports": ["attendance_reports"],
  "attendance-override": ["attendance_override"],
  "leave-settings": ["leave"],
  hr: ["hr"],
  "driver-deliveries": ["drivers"],
  "sales-lost": ["dashboard"],
  grv: ["grv"],
  categories: ["categories"],
  payments: ["payments"],
  warehouse: ["warehouse"],
  settings: ["settings"],
  tasks: ["tasks"],
};

const COMPANY_ALIASES: Record<CustomCompanyKey, string[]> = {
  stl: ["stl", "seetal"],
  sarvah: ["sarvah"],
  shmp: ["shmp"],
  shlaxmi: ["shlaxmi", "shlakshmi"],
};

const EMAIL_RE =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

export type ModuleField = {
  id: string;
  label: string;
  group?: string;
};

/** Parts of a module a custom user can be shown. Missing grants mean every field. */
export const SELLING_MODULE_FIELDS: Record<string, ModuleField[]> = {
  dashboard: [
    { id: "this-month", label: "This month", group: "Performance" },
    { id: "inventory-value", label: "Inventory value", group: "Performance" },
    { id: "top-salesman", label: "Top salesman", group: "Performance" },
    { id: "sales-lost", label: "Sales lost", group: "Performance" },
    { id: "mulkiya", label: "Mulkiya expiring", group: "Needs attention" },
    { id: "vehicle-sharjah", label: "Vehicle Sharjah permit expiring", group: "Needs attention" },
    { id: "visa", label: "Visa expiring", group: "Needs attention" },
    { id: "passport", label: "Passport expiring", group: "Needs attention" },
    { id: "eid", label: "EID expiring", group: "Needs attention" },
    { id: "insurance", label: "Insurance expiring", group: "Needs attention" },
    { id: "sharjah", label: "Sharjah permit expiring", group: "Needs attention" },
    { id: "trade-license", label: "Trade license expiring", group: "Needs attention" },
    { id: "pending-approvals", label: "Pending approvals", group: "Needs attention" },
    { id: "users", label: "Users", group: "Operations" },
    { id: "stores", label: "Stores", group: "Operations" },
    { id: "warehouse-users", label: "Warehouse users", group: "Operations" },
    { id: "inventory-skus", label: "Inventory SKUs", group: "Operations" },
    { id: "monthly-sales", label: "Monthly sales", group: "Insights" },
    { id: "user-mix", label: "User mix", group: "Insights" },
    { id: "top-products", label: "Top products", group: "Insights" },
    { id: "sales-by-salesman", label: "Sales by salesman", group: "Insights" },
  ],
  inventory: [
    { id: "selling-price", label: "Selling price" },
    { id: "quantity", label: "Quantity" },
  ],
  hr: [
    { id: "salary", label: "Salary" },
    { id: "passport", label: "Passport" },
    { id: "eid", label: "Emirates ID" },
    { id: "visa", label: "Visa" },
    { id: "insurance", label: "Insurance and contract" },
  ],
  approvals: [
    { id: "approve-stores", label: "Approve stores" },
    { id: "approve-orders", label: "Approve orders" },
  ],
};

export const SHMP_MODULE_FIELDS: Record<string, ModuleField[]> = {
  dashboard: [
    { id: "this-month", label: "Sales this month", group: "Performance" },
    { id: "inventory-value", label: "Inventory value", group: "Performance" },
    { id: "top-salesman", label: "Top salesman", group: "Performance" },
    { id: "present", label: "Present today", group: "Today" },
    { id: "absent", label: "Absent today", group: "Today" },
    { id: "holiday", label: "On holiday today", group: "Today" },
    { id: "ready-cartons", label: "Cartons ready for delivery", group: "Today" },
    { id: "mulkiya", label: "Mulkiya expiring", group: "Needs attention" },
    { id: "vehicle-sharjah", label: "Vehicle Sharjah permit expiring", group: "Needs attention" },
    { id: "visa", label: "Visa expiring", group: "Needs attention" },
    { id: "passport", label: "Passport expiring", group: "Needs attention" },
    { id: "eid", label: "EID expiring", group: "Needs attention" },
    { id: "insurance", label: "Insurance expiring", group: "Needs attention" },
    { id: "sharjah", label: "Sharjah permit expiring", group: "Needs attention" },
    { id: "trade-license", label: "Trade license expiring", group: "Needs attention" },
    { id: "pending-approvals", label: "Pending approvals", group: "Needs attention" },
    { id: "stores", label: "Stores", group: "Operations" },
    { id: "inventory-skus", label: "Inventory SKUs", group: "Operations" },
    { id: "monthly-sales", label: "Monthly sales", group: "Insights" },
    { id: "top-products", label: "Top products", group: "Insights" },
    { id: "sales-by-salesman", label: "Sales by salesman", group: "Insights" },
    { id: "sales-by-category", label: "Inventory value by category", group: "Insights" },
  ],
  inventory: SELLING_MODULE_FIELDS.inventory,
  hr: SELLING_MODULE_FIELDS.hr,
};

const FIELD_NONE = "__none__";

export type PortalSide = "selling" | "shmp";
export type UserListSide = "admin" | "shmp";

export function companiesForSide(side: UserListSide): CustomCompanyKey[] {
  return side === "admin" ? [...SELLING_COMPANY_KEYS] : ["shmp"];
}

/** Super admins can grant the other portal while creating a custom user. */
export const CROSS_PORTAL_ADMIN_EMAIL = "lav@shrseetal.com";

export function canGrantCrossPortal(email: string | null | undefined) {
  return isSuperAdminEmail(email);
}

/** Companies shown on the create/edit form. Other admins stay on their own side. */
export function companiesOfferedToEditor(
  side: UserListSide,
  email: string | null | undefined,
): CustomCompanyKey[] {
  const native = companiesForSide(side);
  if (!canGrantCrossPortal(email)) return [...native];
  const extra = CUSTOM_COMPANY_KEYS.filter((key) => !native.includes(key));
  return [...native, ...extra];
}

export function moduleFields(company: CustomCompanyKey, moduleId: string) {
  const catalog = company === "shmp" ? SHMP_MODULE_FIELDS : SELLING_MODULE_FIELDS;
  return catalog[moduleId] || [];
}

export function isFieldToken(id: string) {
  return id.includes(":");
}

export function moduleIdsOnly(ids: string[] | undefined) {
  return (ids || []).filter((id) => !isFieldToken(id));
}

/** null means every field. An empty list means none. */
export function selectedFieldIds(
  ids: string[] | undefined,
  moduleId: string,
): string[] | null {
  const prefix = `${moduleId}:`;
  const saved = (ids || [])
    .filter((id) => id.startsWith(prefix))
    .map((id) => id.slice(prefix.length));
  if (saved.length === 0) return null;
  return saved.filter((id) => id !== FIELD_NONE);
}

export function withFieldSelection(
  ids: string[],
  moduleId: string,
  fieldIds: string[] | null,
  knownFieldIds: string[],
) {
  const prefix = `${moduleId}:`;
  const rest = ids.filter((id) => !id.startsWith(prefix));
  if (fieldIds === null) return rest;
  if (fieldIds.length === 0) return [...rest, `${moduleId}:${FIELD_NONE}`];
  const allowed = new Set(knownFieldIds);
  return [
    ...rest,
    ...fieldIds
      .filter((id) => allowed.has(id))
      .map((id) => `${moduleId}:${id}`),
  ];
}

export type CustomModuleMap = Partial<Record<CustomCompanyKey, string[]>>;

export type CustomAccess = {
  companies: CustomCompanyKey[];
  modules: CustomModuleMap;
  /**
   * True after an admin saves the detailed SHMP grants.
   * Until then, an enabled module still means full access inside it.
   */
  explicit?: boolean;
  permissions?: ShmpPermissions | null;
};

export type CustomUserRecord = {
  id: string;
  name: string;
  email: string;
  companies: CustomCompanyKey[];
  modules: CustomModuleMap;
  explicit?: boolean;
  permissions?: ShmpPermissions | null;
};

export function isCustomCompanyKey(value: string): value is CustomCompanyKey {
  return (CUSTOM_COMPANY_KEYS as readonly string[]).includes(value);
}

export function modulesForCompany(company: CustomCompanyKey): PortalModule[] {
  return company === "shmp" ? SHMP_MODULES : SELLING_MODULES;
}

/**
 * Accounts saved before My Products was its own module still reach that
 * catalogue through Inventory. Keep the switch on until an admin saves them.
 */
export function withLegacyMyProductsModule(
  modules: CustomModuleMap,
  explicit?: boolean,
): CustomModuleMap {
  const shmp = [...(modules.shmp || [])];
  const ids = shmp.filter((id) => !id.includes(":"));
  if (explicit || !ids.includes("inventory") || ids.includes("my-products")) return modules;
  const index = shmp.indexOf("inventory");
  shmp.splice(index < 0 ? shmp.length : index + 1, 0, "my-products");
  return { ...modules, shmp };
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function validatePassword(password: string, required: boolean): string | null {
  if (!password) return required ? "Password is required" : null;
  if (password.length < 4) return "Password should be greater than 4 characters";
  if (/\s/.test(password)) return "Password should not contain whitespaces";
  return null;
}

export function sanitizeCustomAccess(
  input: { companies?: unknown; modules?: unknown },
): { ok: true; access: CustomAccess } | { ok: false; error: string } {
  if (!Array.isArray(input.companies) || input.companies.length === 0) {
    return { ok: false, error: "Select at least one company" };
  }
  const companies: CustomCompanyKey[] = [];
  for (const raw of input.companies) {
    const key = String(raw || "").trim().toLowerCase();
    if (!isCustomCompanyKey(key)) {
      return { ok: false, error: "Unknown company" };
    }
    if (!companies.includes(key)) companies.push(key);
  }
  const modulesInput =
    input.modules && typeof input.modules === "object"
      ? (input.modules as Record<string, unknown>)
      : {};
  const modules: CustomModuleMap = {};
  let enabled = 0;
  for (const company of companies) {
    const allowed = new Set(modulesForCompany(company).map((item) => item.id));
    const knownFields = new Map(
      [...allowed].map((moduleId) => [
        moduleId,
        new Set(moduleFields(company, moduleId).map((field) => field.id)),
      ]),
    );
    const rawList = modulesInput[company];
    const picked = Array.isArray(rawList) ? rawList.map((id) => String(id)) : [];
    const next = [
      ...new Set(
        picked.filter((id) => allowed.has(id) || fieldTokenAllowed(company, id, knownFields)),
      ),
    ];
    const turnedOn = new Set(next.filter((id) => allowed.has(id)));
    const kept = next.filter((id) => {
      if (allowed.has(id)) return true;
      const moduleId = id.slice(0, id.indexOf(":"));
      return turnedOn.has(moduleId);
    });
    for (const moduleId of turnedOn) {
      const prefix = `${moduleId}:`;
      const hadFieldTokens = picked.some((id) => id.startsWith(prefix));
      const keptFieldTokens = kept.some((id) => id.startsWith(prefix));
      if (hadFieldTokens && !keptFieldTokens) kept.push(`${moduleId}:${FIELD_NONE}`);
    }
    modules[company] = kept;
    enabled += turnedOn.size;
  }
  if (enabled === 0) {
    return { ok: false, error: "Turn on at least one module" };
  }
  return { ok: true, access: { companies, modules } };
}

/** Cookie value. Missing means a normal account. Invalid means no modules. */
export function readCustomAccess(value: unknown): CustomAccess | null {
  if (value == null) return null;
  const record =
    typeof value === "object"
      ? (value as {
          companies?: unknown;
          modules?: unknown;
          explicit?: unknown;
          permissions?: unknown;
        })
      : {};
  const result = sanitizeCustomAccess(record);
  if (!result.ok) return { companies: [], modules: {} };
  const explicit = record.explicit === true || record.permissions != null;
  const permissions = explicit ? sanitizeShmpPermissions(record.permissions) : null;
  return {
    ...result.access,
    ...(explicit ? { explicit: true } : {}),
    ...(permissions && permissions.ok ? { permissions: permissions.permissions } : {}),
  };
}

export function validateCustomUserInput(
  input: unknown,
  mode: "create" | "update",
):
  | {
      ok: true;
      value: { name: string; email: string; password: string; access: CustomAccess };
    }
  | { ok: false; error: string } {
  const body =
    input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const name = String(body.name || "").trim();
  const email = normalizeEmail(String(body.email || ""));
  const password = String(body.password || "");
  if (!name) return { ok: false, error: "Name is required" };
  if (name.length > 120) return { ok: false, error: "Name is too long" };
  if (!email || !EMAIL_RE.test(email)) {
    return { ok: false, error: "Enter a valid email" };
  }
  const passwordError = validatePassword(password, mode === "create");
  if (passwordError) return { ok: false, error: passwordError };
  const access = sanitizeCustomAccess({
    companies: body.companies,
    modules: body.modules,
  });
  if (!access.ok) return access;
  const next: CustomAccess = { ...access.access };
  if (Object.prototype.hasOwnProperty.call(body, "permissions")) {
    if (body.permissions == null) {
      next.explicit = false;
      next.permissions = null;
    } else {
      const permissions = sanitizeShmpPermissions(body.permissions);
      if (!permissions.ok) return permissions;
      next.explicit = true;
      next.permissions = permissions.permissions;
    }
  }
  return { ok: true, value: { name, email, password, access: next } };
}

export function environmentsForAccess(access: CustomAccess): AppSide[] {
  const envs: AppSide[] = [];
  const selling = SELLING_COMPANY_KEYS.some(
    (key) => moduleIdsOnly(access.modules[key]).length > 0,
  );
  if (selling) envs.push("stl");
  if (moduleIdsOnly(access.modules.shmp).length > 0) envs.push("shmp");
  return envs;
}

/** API module list. A placeholder keeps an empty list from meaning full access. */
export function apiModuleKeysForAccess(access: CustomAccess): string[] {
  const keys = new Set<string>();
  let selling = false;
  for (const company of SELLING_COMPANY_KEYS) {
    const enabled = access.modules[company] || [];
    if (!access.companies.includes(company) || enabled.length === 0) continue;
    selling = true;
    for (const id of enabled) {
      for (const key of SELLING_API_KEYS[id] || []) keys.add(key);
    }
  }
  if (!selling) keys.add("__none__");
  return [...keys];
}

function fieldTokenAllowed(
  company: CustomCompanyKey,
  id: string,
  knownFields: Map<string, Set<string>>,
) {
  const split = id.indexOf(":");
  if (split <= 0) return false;
  const moduleId = id.slice(0, split);
  const fieldId = id.slice(split + 1);
  const fields = knownFields.get(moduleId);
  if (!fields) return false;
  return fieldId === FIELD_NONE || fields.has(fieldId);
}

export function moduleEnabled(
  access: CustomAccess,
  company: CustomCompanyKey,
  moduleId: string,
) {
  return (access.modules[company] || []).includes(moduleId);
}

/** Full admins see every field. A module with no field tokens still shows every field. */
export function portalFieldVisible(
  access: CustomAccess | null | undefined,
  portal: PortalSide,
  moduleId: string,
  fieldId: string,
) {
  if (!access) return true;
  if (portal === "shmp") return shmpFieldOn(access, moduleId, fieldId);
  const keys = SELLING_COMPANY_KEYS;
  const companies = keys.filter(
    (key) => access.companies.includes(key) && moduleEnabled(access, key, moduleId),
  );
  if (companies.length === 0) return false;
  return companies.some((key) => {
    const selected = selectedFieldIds(access.modules[key], moduleId);
    return selected === null || selected.includes(fieldId);
  });
}

export function userMatchesSide(
  companies: CustomCompanyKey[],
  side: UserListSide,
) {
  const allowed = new Set(companiesForSide(side));
  return companies.some((key) => allowed.has(key));
}

export function sideModuleCount(
  access: Pick<CustomAccess, "companies" | "modules">,
  side: UserListSide,
) {
  return companiesForSide(side).reduce((total, key) => {
    if (!access.companies.includes(key)) return total;
    return total + moduleIdsOnly(access.modules[key]).length;
  }, 0);
}

function sellingModuleOn(access: CustomAccess, moduleId: string) {
  return SELLING_COMPANY_KEYS.some(
    (key) =>
      access.companies.includes(key) && moduleEnabled(access, key, moduleId),
  );
}

export function sellingModuleVisible(access: CustomAccess, moduleId: string) {
  if (!sellingModuleOn(access, moduleId)) return false;
  if (moduleId === "drivers-vehicles") {
    const grant = access.permissions?.selling;
    return !grant || grant.actions.read === true;
  }
  if (moduleId === "my-company") {
    return (SELLING_COMPANY_KEYS as readonly SellingCompanyKey[]).some((key) =>
      sellingDocumentReadOn(access, key),
    );
  }
  return true;
}

function sellingDocumentReadOn(access: CustomAccess, company: SellingCompanyKey) {
  if (!access.companies.includes(company) || !moduleEnabled(access, company, "my-company")) {
    return false;
  }
  const grant = access.permissions?.sellingMyCompany?.[company];
  return !grant || grant.actions.read === true;
}

export type FleetPortal = "selling" | "shmp";

/** Missing fleet grant means every driver and vehicle, until user management saves one. */
export function fleetActionOn(
  access: CustomAccess | null | undefined,
  portal: FleetPortal,
  action: "create" | "read" | "update" | "delete",
) {
  if (!access) return true;
  if (portal === "shmp") return shmpActionOn(access, "drivers-vehicles", action);
  if (!sellingModuleOn(access, "drivers-vehicles")) return false;
  const grant = access.permissions?.selling;
  if (!grant) return true;
  return grant.actions[action] === true;
}

export function fleetRecordOn(
  access: CustomAccess | null | undefined,
  portal: FleetPortal,
  kind: "drivers" | "vehicles",
  id: string,
) {
  if (!access) return true;
  if (!fleetActionOn(access, portal, "read")) return false;
  if (portal === "shmp") {
    return shmpRecordAllowed(access, "drivers-vehicles", kind, id);
  }
  const grant = access.permissions?.selling;
  if (!grant) return true;
  return scopeAllows(grant[kind], id);
}

export function sellingMyCompanyForEditor(access?: {
  companies?: readonly string[];
  modules?: CustomModuleMap;
  permissions?: ShmpPermissions | null;
} | null): Record<SellingCompanyKey, CompanyDocumentGrant> {
  const saved = access?.permissions?.sellingMyCompany;
  const grants = {} as Record<SellingCompanyKey, CompanyDocumentGrant>;
  for (const key of SELLING_COMPANY_KEYS as readonly SellingCompanyKey[]) {
    if (saved?.[key]) {
      grants[key] = saved[key];
      continue;
    }
    const on =
      (access?.companies || []).includes(key) &&
      (access?.modules?.[key] || []).includes("my-company");
    grants[key] = on ? fullCompanyDocumentGrant() : freshCompanyDocumentGrant();
  }
  return grants;
}

export function sellingFleetForEditor(
  access?: {
    modules?: CustomModuleMap;
    permissions?: ShmpPermissions | null;
  } | null,
): FleetGrant {
  if (access?.permissions?.selling) return access.permissions.selling;
  const on = SELLING_COMPANY_KEYS.some((key) =>
    (access?.modules?.[key] || []).includes("drivers-vehicles"),
  );
  return on ? fullFleetGrant() : newFleetGrant();
}

/**
 * Permissions to store with a custom user.
 * An editor who cannot see one side keeps that side's grants.
 * A Seetal save of an older SHMP account writes full SHMP grants so turning
 * explicit permissions on does not lock those modules.
 */
export function permissionsPayloadForSave(input: {
  offered: readonly CustomCompanyKey[];
  companies: readonly CustomCompanyKey[];
  modules: CustomModuleMap;
  shmpPermissions: ShmpPermissions;
  sellingFleet: FleetGrant;
  sellingMyCompany?: Partial<Record<SellingCompanyKey, CompanyDocumentGrant>>;
  existing?: { explicit?: boolean; permissions?: ShmpPermissions | null } | null;
}): ShmpPermissions | undefined {
  const offered = new Set(input.offered);
  const canEditShmp = offered.has("shmp");
  const canEditSelling = SELLING_COMPANY_KEYS.some((key) => offered.has(key));
  const shmpSelected = input.companies.includes("shmp");
  const sellingFleetOn = SELLING_COMPANY_KEYS.some(
    (key) =>
      input.companies.includes(key) &&
      (input.modules[key] || []).includes("drivers-vehicles"),
  );
  const sellingDocumentsOn = SELLING_COMPANY_KEYS.some(
    (key) =>
      input.companies.includes(key) &&
      (input.modules[key] || []).includes("my-company"),
  );
  const existingSelling = input.existing?.permissions?.selling;
  const existingDocuments = input.existing?.permissions?.sellingMyCompany;
  const shouldSend =
    (canEditShmp && shmpSelected) ||
    (canEditSelling && (sellingFleetOn || sellingDocumentsOn)) ||
    (canEditSelling && !sellingFleetOn && Boolean(existingSelling)) ||
    (canEditSelling && !sellingDocumentsOn && Boolean(existingDocuments));
  if (!shouldSend) return undefined;

  const shmp = canEditShmp
    ? shmpSelected
      ? input.shmpPermissions.shmp
      : {}
    : input.existing?.explicit && input.existing.permissions
      ? input.existing.permissions.shmp
      : permissionsForEditor({
          companies: input.companies,
          modules: { shmp: input.modules.shmp },
        }).shmp;

  const selling = !canEditSelling
    ? existingSelling
    : sellingFleetOn
      ? input.sellingFleet
      : undefined;

  const sellingMyCompany = sellingDocumentPayload(input, canEditSelling);

  return {
    version: 1,
    shmp,
    ...(selling ? { selling } : {}),
    ...(sellingMyCompany ? { sellingMyCompany } : {}),
  };
}

function sellingDocumentPayload(
  input: {
    companies: readonly CustomCompanyKey[];
    modules: CustomModuleMap;
    sellingMyCompany?: Partial<Record<SellingCompanyKey, CompanyDocumentGrant>>;
    existing?: { permissions?: ShmpPermissions | null } | null;
  },
  canEditSelling: boolean,
): ShmpPermissions["sellingMyCompany"] {
  if (!canEditSelling) return input.existing?.permissions?.sellingMyCompany;
  const next: NonNullable<ShmpPermissions["sellingMyCompany"]> = {};
  for (const key of SELLING_COMPANY_KEYS as readonly SellingCompanyKey[]) {
    const on =
      input.companies.includes(key) &&
      (input.modules[key] || []).includes("my-company");
    if (!on) continue;
    next[key] =
      input.sellingMyCompany?.[key] ||
      input.existing?.permissions?.sellingMyCompany?.[key] ||
      fullCompanyDocumentGrant();
  }
  return Object.keys(next).length ? next : undefined;
}

export function shmpModuleVisible(access: CustomAccess, moduleId: string) {
  return shmpModuleAllowed(access, moduleId);
}

export function companyKeysWithModule(access: CustomAccess, moduleId: string) {
  return access.companies.filter((key) => moduleEnabled(access, key, moduleId));
}

function prefixHit(pathname: string, prefix: string) {
  if (prefix === "/admin" || prefix === "/shmp") return pathname === prefix;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function longestMatch(modules: PortalModule[], pathname: string) {
  let best: PortalModule | null = null;
  let bestLen = -1;
  for (const item of modules) {
    for (const prefix of item.match ?? [item.href]) {
      if (prefixHit(pathname, prefix) && prefix.length > bestLen) {
        best = item;
        bestLen = prefix.length;
      }
    }
  }
  return best;
}

/** User management and the sales map stay closed to every custom account. */
export function customUserRestrictedPath(pathname: string) {
  return (
    prefixHit(pathname, "/admin/users") ||
    prefixHit(pathname, "/shmp/users") ||
    prefixHit(pathname, "/admin/permissions") ||
    prefixHit(pathname, "/admin/targets") ||
    prefixHit(pathname, "/admin/sales-map") ||
    prefixHit(pathname, "/admin/tracking") ||
    prefixHit(pathname, "/admin/activity-log") ||
    prefixHit(pathname, "/shmp/activity-log")
  );
}

export function canCustomUserAccessPath(access: CustomAccess, pathname: string) {
  if (customUserRestrictedPath(pathname)) return false;
  if (prefixHit(pathname, "/shmp/biometric") || prefixHit(pathname, "/admin/biometric")) {
    return shmpActionOn(access, "attendance", "devices");
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const item = longestMatch(SELLING_MODULES, pathname);
    return item ? sellingModuleVisible(access, item.id) : false;
  }
  if (pathname === "/shmp" || pathname.startsWith("/shmp/")) {
    const item = longestMatch(SHMP_MODULES, pathname);
    return item ? shmpNavVisible(access, item.id) : false;
  }
  return true;
}

export function firstAllowedPath(access: CustomAccess, env: AppSide): string | null {
  const modules = env === "shmp" ? SHMP_MODULES : SELLING_MODULES;
  const visible =
    env === "shmp"
      ? (id: string) => shmpNavVisible(access, id)
      : (id: string) => sellingModuleVisible(access, id);
  return modules.find((item) => visible(item.id))?.href ?? null;
}

export function customHomePath(
  access: CustomAccess,
  envs: AppSide[],
  selected: AppSide | null,
): string {
  if (envs.length > 1 && !selected) return "/select-environment";
  const env = selected && envs.includes(selected) ? selected : envs[0];
  if (!env) return "/no-access";
  return (
    firstAllowedPath(access, env) ||
    firstAllowedPath(access, env === "stl" ? "shmp" : "stl") ||
    "/no-access"
  );
}

function normalizeCompanyToken(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function tokenMatches(key: CustomCompanyKey, token: string) {
  if (COMPANY_ALIASES[key].includes(token)) return true;
  if (isHoldingCompany({ name: token, prefix: token })) return false;
  if (key === "stl" && token.startsWith("stl")) return true;
  if (key === "sarvah" && token.includes("sarvah")) return true;
  if (key === "shmp" && token.includes("shmp")) return true;
  if (
    key === "shlaxmi" &&
    (token.includes("shlaxmi") || token.includes("shlakshmi"))
  ) {
    return true;
  }
  return false;
}

export function companyKeyFromRecord(company: {
  name?: string;
  prefix?: string;
}): CustomCompanyKey | null {
  const tokens = [company.name, company.prefix]
    .map((value) => normalizeCompanyToken(String(value || "")))
    .filter(Boolean);
  for (const key of CUSTOM_COMPANY_KEYS) {
    if (tokens.some((token) => COMPANY_ALIASES[key].includes(token))) return key;
  }
  for (const key of CUSTOM_COMPANY_KEYS) {
    if (tokens.some((token) => tokenMatches(key, token))) return key;
  }
  return null;
}

export function filterCompaniesForModule<
  T extends { name?: string; prefix?: string },
>(
  companies: T[],
  access: CustomAccess | null | undefined,
  moduleId: string,
): T[] {
  if (!access) return companies;
  const keys = new Set(companyKeysWithModule(access, moduleId));
  return companies.filter((company) => {
    if (
      moduleId === "stock-transfer" &&
      keys.size > 0 &&
      isHoldingCompany(company)
    ) {
      return true;
    }
    const key = companyKeyFromRecord(company);
    return key !== null && keys.has(key);
  });
}

export function enabledModuleCount(access: Pick<CustomAccess, "companies" | "modules">) {
  return access.companies.reduce(
    (total, key) => total + moduleIdsOnly(access.modules[key]).length,
    0,
  );
}
