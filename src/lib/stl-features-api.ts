import { describeApiError } from "./api-error-message";
import { getStoredAuth } from "./auth";
import { noteRejectedSession } from "./session";

const REMOTE_API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE ?? "https://stl-api-testing.herokuapp.com"
).replace(/\/$/, "");

function apiBase(): string {
  return typeof window === "undefined" ? REMOTE_API_BASE : "/stl-api";
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  if (!isFormData && !headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("x-stl-client", "web");
  const user = getStoredAuth();
  const sentToken = Boolean(user?.token);
  if (user?.token) {
    headers.set("Authorization", user.token);
    headers.set("auth-token", user.token);
  }

  const res = await fetch(`${apiBase()}${path}`, {
    ...options,
    cache: "no-store",
    headers,
  });
  if (sentToken) noteRejectedSession(res.status);
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(
      describeApiError(body, text || res.statusText || "Request failed"),
      res.status,
    );
  }
  return body as T;
}

export type CompanyKey = "stl" | "shmp";

export type SalesAccountPerformanceBlock = {
  delivered: number;
  target: number | null;
  progress: number | null;
  companyId?: string | null;
  targetSet?: boolean;
};

export type SalesAccountDashboard = {
  now: { date: string; time: string; timezone: string; iso: string };
  companyId: string | null;
  companyKey: string | null;
  attendance: {
    status: string;
    checkedIn: boolean;
    checkedOut: boolean;
    attendance: unknown;
    override: unknown;
  };
  monthAttendance: {
    present: number;
    leave: number;
    absent: number;
    days: number;
  };
  leave: {
    year: number;
    entitlements: { annual: number; sick: number };
    used: { annual: number; sick: number };
    pending: { annual: number; sick: number; count: number };
    remaining: { annual: number; sick: number };
  };
  performance: {
    year: number;
    month: number;
    totalDelivered: number;
    stl: SalesAccountPerformanceBlock;
    shmp: SalesAccountPerformanceBlock;
    combined?: {
      delivered: number;
      target: number | null;
      progress: number | null;
      targetSet: boolean;
    };
  };
  monthlySales: {
    current: { year: number; month: number; total: number };
    previous: { year: number; month: number; total: number };
    delta: number;
    deltaPct: number | null;
  };
  tradeLicenses: {
    count: number;
    stores: Array<{
      id: string;
      name: string;
      tradeLicenseExpiry: string | null;
      daysRemaining: number;
    }>;
  };
  topProduct: {
    name: string;
    itemCode?: string;
    revenue: number;
    qty: number;
  } | null;
  topCustomer: {
    name: string;
    address?: string;
    value: number;
    orders: number;
  } | null;
  categoryDistribution: Array<{
    categoryId: string | null;
    name: string;
    revenue: number;
  }>;
};

export type VisaExpiryPerson = {
  id: string;
  name?: string;
  email?: string;
  role?: string;
  source?: "employee" | "user" | "staff" | string;
  scope?: "stl" | "shmp" | string;
  expiryDate?: string;
};

export type ExpiryAlertBucket = {
  count: number;
  employees: VisaExpiryPerson[];
  users: VisaExpiryPerson[];
  staff?: VisaExpiryPerson[];
};

export type AdminKpiDashboard = {
  now: { date: string; time: string; timezone: string };
  companyKey: string | null;
  companyId: string | null;
  topSalesman: {
    salesId: string;
    name?: string;
    email?: string;
    delivered: number;
    target: number | null;
    progress: number | null;
  } | null;
  topProducts: Array<{
    productId: string;
    name: string;
    itemCode?: string;
    revenue: number;
    qty: number;
  }>;
  salesmanGraph: Array<{
    salesId: string;
    name: string;
    delivered: number;
    target: number | null;
    stl: number;
    shmp: number;
  }>;
  monthlySales: {
    current: { year: number; month: number; total: number };
    previous: { year: number; month: number; total: number };
    delta: number;
    deltaPct: number | null;
  };
  users: {
    total: number;
    salesmen: number;
    warehouse: number;
    admins: number;
    supervisors: number;
  };
  inventoryValue: number;
  salesLost: {
    totalLost: number;
    lineCount: number;
    year: number;
    month: number;
  };
  visaExpiry: ExpiryAlertBucket;
  passportExpiry?: ExpiryAlertBucket;
  eidExpiry?: ExpiryAlertBucket;
  insuranceExpiry?: ExpiryAlertBucket;
  sharjahPermitExpiry?: ExpiryAlertBucket;
  counts?: {
    stores: number;
    expiredTradeLicenses: number;
    pendingApprovals: number;
    inventorySkus: number;
  };
};

export async function getSalesAccountDashboard(
  userId: string,
  opts?: { companyKey?: CompanyKey; companyId?: string },
) {
  const qs = new URLSearchParams({ userId });
  if (opts?.companyKey) qs.set("companyKey", opts.companyKey);
  if (opts?.companyId) qs.set("companyId", opts.companyId);
  return request<SalesAccountDashboard>(`/sales/account?${qs}`);
}

export async function getAdminKpiDashboard(
  userId: string,
  opts?: { companyKey?: CompanyKey; companyId?: string; fresh?: boolean },
) {
  const qs = new URLSearchParams({ userId });
  if (opts?.companyKey) qs.set("companyKey", opts.companyKey);
  if (opts?.companyId) qs.set("companyId", opts.companyId);
  if (opts?.fresh) qs.set("fresh", "1");
  return request<AdminKpiDashboard>(`/admin/dashboard?${qs}`);
}

export type AdminSalesmanBreakdown = {
  salesman: { id: string; name?: string; email?: string };
  year: number;
  month: number;
  companyKey: CompanyKey | null;
  delivered: number;
  target: number | null;
  progress: number | null;
  performance: {
    totalDelivered: number;
    stl: {
      delivered: number;
      target: number | null;
      progress: number | null;
    };
    shmp: {
      delivered: number;
      target: number | null;
      progress: number | null;
    };
  };
  products: Array<{
    productId: string;
    name: string;
    itemCode?: string;
    revenue: number;
    qty: number;
  }>;
  stores: Array<{
    storeId: string;
    name: string;
    address?: string;
    value: number;
    orders: number;
  }>;
  orders: Array<{
    orderId: string;
    invoiceNumber?: string;
    date?: string;
    storeId?: string;
    storeName?: string;
    amount: number;
    companyKey?: string;
    placedByName?: string;
  }>;
};

export async function getAdminSalesmanBreakdown(
  userId: string,
  salesId: string,
  opts?: { companyKey?: CompanyKey; year?: number; month?: number },
) {
  const qs = new URLSearchParams({ userId });
  if (opts?.companyKey) qs.set("companyKey", opts.companyKey);
  if (opts?.year) qs.set("year", String(opts.year));
  if (opts?.month) qs.set("month", String(opts.month));
  return request<AdminSalesmanBreakdown>(
    `/admin/dashboard/salesman/${encodeURIComponent(salesId)}?${qs}`,
  );
}

export async function getAdminSalesLost(
  userId: string,
  opts?: { companyKey?: CompanyKey; year?: number; month?: number },
) {
  const qs = new URLSearchParams({ userId });
  if (opts?.companyKey) qs.set("companyKey", opts.companyKey);
  if (opts?.year) qs.set("year", String(opts.year));
  if (opts?.month) qs.set("month", String(opts.month));
  return request<{
    year: number;
    month: number;
    totalLost: number;
    lineCount: number;
    products: Array<{
      productId: string;
      productName: string;
      itemCode?: string;
      categoryName?: string;
      quantityReq: number;
      lostValue: number;
      orderCount: number;
    }>;
  }>(`/admin/dashboard/sales-lost?${qs}`);
}

export async function getLeaveSettings(userId: string, companyId?: string) {
  const qs = new URLSearchParams({ userId });
  if (companyId) qs.set("companyId", companyId);
  return request<{
    resolved: { annualLeaveDays: number; sickLeaveDays: number };
    defaults: { annualLeaveDays: number; sickLeaveDays: number };
    settings: unknown[];
  }>(`/admin/leave-settings?${qs}`);
}

export async function saveLeaveSettings(payload: {
  userId: string;
  annualLeaveDays: number;
  sickLeaveDays: number;
  companyId?: string | null;
}) {
  return request<unknown>("/admin/leave-settings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type SalarySlip = {
  name: string;
  period: { year: number; month: number; label: string };
  attendance: {
    calendarDays: number;
    totalLabel: string;
    weekdaysWorked: string;
    sundaysWorked: string;
    publicHolidaysWorked: string;
    sundayAllowanceDays: string;
    weekdaysInMonth: number;
    sundaysInMonth: number;
    publicHolidaysInMonth: number;
  };
  amounts: {
    basicSalary: number;
    weekdayOt: number;
    sundayOt: number;
    publicHolidayOt: number;
    otherBenefits: number;
    sundayAllowance: number;
    totalPayable: number;
  };
  rates: {
    wageDays: number;
    standardHours: number;
    shiftHours: number;
    breakHours: number;
    actualHours: number;
    extraHours: number;
    weekdayMultiplier: number;
    sundayMultiplier: number;
    publicHolidayMultiplier: number;
    sundayAllowancePerDay: number;
    sundayAllowanceSource: "company" | "employee";
    dailyBasicWage: number;
    hourlyBasicWage: number;
  };
  holidayLines: Array<{ date: string; name: string; multiplier: number }>;
};

export type StoredSalarySlip = {
  year: number;
  month: number;
  file: {
    key: string;
    fileName: string;
    contentType?: string;
    url?: string;
  };
};

export async function getSalarySlip(
  userId: string,
  kind: "user" | "staff" | "employee",
  id: string,
  year: number,
  month: number,
) {
  const qs = new URLSearchParams({
    userId,
    year: String(year),
    month: String(month),
  });
  return request<SalarySlip>(`/admin/hr/salary-slip/${kind}/${encodeURIComponent(id)}?${qs}`);
}

export async function getStoredSalarySlips(
  userId: string,
  kind: "user" | "staff" | "employee",
  id: string,
) {
  const qs = new URLSearchParams({ userId });
  return request<{ slips: StoredSalarySlip[] }>(
    `/admin/hr/salary-slips/${kind}/${encodeURIComponent(id)}?${qs}`,
  );
}

export async function saveStoredSalarySlip(
  userId: string,
  kind: "user" | "staff" | "employee",
  id: string,
  year: number,
  month: number,
  file: { key: string; fileName: string; contentType?: string },
) {
  return request<{ slips: StoredSalarySlip[] }>(
    `/admin/hr/salary-slips/${kind}/${encodeURIComponent(id)}`,
    {
      method: "POST",
      body: JSON.stringify({ userId, year, month, file }),
    },
  );
}

export async function deleteStoredSalarySlip(
  userId: string,
  kind: "user" | "staff" | "employee",
  id: string,
  year: number,
  month: number,
) {
  const qs = new URLSearchParams({
    userId,
    year: String(year),
    month: String(month),
  });
  return request<{ slips: StoredSalarySlip[] }>(
    `/admin/hr/salary-slips/${kind}/${encodeURIComponent(id)}?${qs}`,
    { method: "DELETE" },
  );
}

export type PayrollConfig = {
  wageDays: number;
  standardHours: number;
  shiftHours: number;
  breakHours: number;
  weekdayMultiplier: number;
  sundayMultiplier: number;
  publicHolidayMultiplier: number;
  sundayAllowance: number;
  companyId?: string | null;
  source?: "company" | "global" | "default";
};

export type PublicHolidayRow = {
  id: string;
  date: string;
  name: string;
  multiplier: number | null;
  companyId: string | null;
  scope: "company" | "global";
};

export async function getPayrollSettings(userId: string, companyId?: string, year?: number) {
  const qs = new URLSearchParams({ userId });
  if (companyId) qs.set("companyId", companyId);
  if (year) qs.set("year", String(year));
  return request<{
    resolved: PayrollConfig;
    defaults: PayrollConfig;
    holidays: PublicHolidayRow[];
    year: number;
  }>(`/admin/payroll/settings?${qs}`);
}

export async function savePayrollSettings(
  userId: string,
  companyId: string | null,
  config: Omit<PayrollConfig, "companyId" | "source">,
) {
  return request<PayrollConfig>("/admin/payroll/settings", {
    method: "POST",
    body: JSON.stringify({ userId, companyId, ...config }),
  });
}

export async function addPublicHoliday(
  userId: string,
  payload: { companyId?: string | null; date: string; name: string; multiplier?: number | null },
) {
  return request<PublicHolidayRow>("/admin/payroll/holidays", {
    method: "POST",
    body: JSON.stringify({ userId, ...payload }),
  });
}

export async function deletePublicHoliday(userId: string, id: string) {
  return request<{ ok: boolean }>(
    `/admin/payroll/holidays/${encodeURIComponent(id)}?userId=${encodeURIComponent(userId)}`,
    { method: "DELETE" },
  );
}

export type PayrollAbsentOrSickDate = {
  date: string;
  kind: "absent" | "sick";
};

export type PayrollRegisterRow = {
  id: string;
  kind: "staff" | "employee";
  name: string;
  absentDays: number;
  presentDays: number;
  /** Morning check-ins after 5:45 AM Dubai. Does not change pay. */
  lateDays?: number;
  leaveDays: number;
  holidayDays?: number;
  absentOrSickDates?: PayrollAbsentOrSickDate[];
  sundayDays?: number;
  basicSalary: number;
  otherBenefits: number;
  /** This person's Sunday rate. Empty when the company rate is used. */
  sundayAllowance?: number | null;
  otSundays: number;
  totalSalary: number;
  food: number;
  foodChargeable?: boolean;
  foodPerMonth?: number;
  fines?: number;
  loanBalance?: number;
  loanDeduction?: number;
  finalPay: number;
  companyId?: string;
  attendanceType?: string;
  attendanceId?: string;
};

export type PayrollRegister = {
  scope: "stl" | "shmp";
  year: number;
  month: number;
  label: string;
  calendarDays: number;
  foodPerMonth: number;
  foodSplit?: { mode: "total" | "share"; amount: number } | null;
  rows: PayrollRegisterRow[];
};

export async function getPayrollRegister(
  userId: string,
  scope: "stl" | "shmp",
  year: number,
  month: number,
) {
  const qs = new URLSearchParams({
    userId,
    scope,
    year: String(year),
    month: String(month),
  });
  return request<PayrollRegister>(`/admin/payroll/register?${qs}`);
}

export async function savePayrollRow(
  userId: string,
  payload: {
    scope: "shmp";
    year: number;
    month: number;
    id: string;
    kind: "staff" | "employee";
    presentDays: number;
    basicSalary: number;
    otherBenefits: number;
    totalSalary: number;
    sundayAllowance?: number | "";
    otAmount?: number | "";
    foodServed: boolean;
    foodPerMonth?: number | "";
    fines: number;
    loanDeduction?: number;
  },
) {
  return request<PayrollRegister>("/admin/payroll/row", {
    method: "POST",
    body: JSON.stringify({ userId, ...payload }),
  });
}

export async function savePayrollFood(
  userId: string,
  payload: {
    scope: "shmp";
    year: number;
    month: number;
    mode: "total" | "share" | "standard";
    amount?: number;
  },
) {
  return request<PayrollRegister>("/admin/payroll/food", {
    method: "POST",
    body: JSON.stringify({ userId, ...payload }),
  });
}

export async function recordHrFine(
  userId: string,
  payload: {
    kind: "staff" | "employee" | "user";
    id: string;
    amount: number;
    date: string;
    reason: string;
  },
) {
  return request<HrStaff>("/admin/hr/fines", {
    method: "POST",
    body: JSON.stringify({ userId, ...payload }),
  });
}

export type HrStaffAttendanceMark = {
  staffId: string;
  date: string;
  status: "present" | "absent" | "leave" | "holiday" | string;
  leaveType?: string | null;
  reason?: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
};

export async function getHrStaffAttendance(
  userId: string,
  scope: "stl" | "shmp",
  from: string,
  to: string,
) {
  const qs = new URLSearchParams({ userId, scope, from, to });
  return request<{ marks: HrStaffAttendanceMark[] }>(
    `/admin/hr/staff-attendance?${qs}`,
  );
}

export async function markHrStaffAttendance(
  adminUserId: string,
  staffId: string,
  payload: {
    date: string;
    status: "present" | "absent" | "leave" | "holiday";
    leaveType?: "annual" | "sick";
    reason?: string;
  },
) {
  return request<HrStaffAttendanceMark>(
    `/admin/hr/staff/${encodeURIComponent(staffId)}/attendance`,
    {
      method: "POST",
      body: JSON.stringify({ userId: adminUserId, ...payload }),
    },
  );
}

export async function getModuleAccessMe(userId: string) {
  return request<{
    modules: string[];
    moduleAccess: string[] | null;
    effectiveModules: string[];
    canEditPermissions: boolean;
  }>(`/admin/module-access/me?userId=${encodeURIComponent(userId)}`);
}

export async function getModuleAccessUsers(userId: string) {
  return request<{
    modules: string[];
    users: Array<{
      id: string;
      name: string;
      email: string;
      role: string;
      isSuperAdmin: boolean;
      moduleAccess: string[] | null;
      effectiveModules: string[];
    }>;
  }>(`/admin/module-access/users?userId=${encodeURIComponent(userId)}`);
}

export async function updateModuleAccess(
  adminUserId: string,
  targetUserId: string,
  moduleAccess: string[] | null,
) {
  return request<unknown>(`/admin/module-access/users/${targetUserId}`, {
    method: "PUT",
    body: JSON.stringify({ userId: adminUserId, moduleAccess }),
  });
}

export async function overrideSalesAttendance(payload: {
  userId: string;
  salesId: string;
  date: string;
  status: "present" | "absent" | "leave" | "holiday";
  leaveType?: "annual" | "sick";
  reason?: string;
  companyId?: string;
}) {
  return request<unknown>("/admin/attendance/override", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getAttendanceOverrides(
  userId: string,
  from?: string,
  to?: string,
) {
  const qs = new URLSearchParams({ userId });
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  return request<{
    overrides: Array<{
      sales?: { _id?: string; name?: string } | string;
      date?: string;
      status?: string;
    }>;
  }>(`/admin/attendance/override?${qs}`);
}

export async function getSalesAttendanceReport(
  userId: string,
  opts: {
    companyKey?: CompanyKey | "all";
    from?: string;
    to?: string;
    year?: number;
    month?: number;
  },
) {
  const qs = new URLSearchParams({ userId });
  if (opts.companyKey && opts.companyKey !== "all") {
    qs.set("companyKey", opts.companyKey);
  }
  if (opts.from) qs.set("from", opts.from);
  if (opts.to) qs.set("to", opts.to);
  if (opts.year) qs.set("year", String(opts.year));
  if (opts.month) qs.set("month", String(opts.month));
  return request<{
    companyKey: string;
    from: string;
    to: string;
    timezone: string;
    rows: Array<{
      sales: { id: string; name: string; email: string };
      summary: {
        present: number;
        absent: number;
        leave: number;
        days: number;
      };
      days: Array<{
        date: string;
        status: string;
        checkInAt?: string | null;
        checkOutAt?: string | null;
        overridden?: boolean;
      }>;
    }>;
  }>(`/admin/attendance/reports/sales?${qs}`);
}

export async function getHrStaff(
  userId: string,
  opts?: { companyId?: string; role?: string; scope?: "stl" | "shmp" },
) {
  const qs = new URLSearchParams({ userId });
  if (opts?.companyId) qs.set("companyId", opts.companyId);
  if (opts?.role) qs.set("role", opts.role);
  if (opts?.scope) qs.set("scope", opts.scope);
  return request<{ staff: HrStaff[] }>(`/admin/hr?${qs}`);
}

export type HrFileRef = {
  key: string;
  fileName: string;
  contentType?: string;
  url?: string;
};

export type HrStaff = {
  id: string;
  kind?: "user" | "staff" | "employee";
  scope?: "stl" | "shmp";
  name: string;
  email: string;
  role: string;
  linkedUserId?: string | null;
  mobileNumber?: string;
  yearsOfService?: number | null;
  joiningDate?: string | null;
  /** Machine-issued terminal user id (e.g. device enrollment id). */
  biometricUserId?: string;
  /** day is 5:30 AM–5:30 PM. night is 5:30 PM–5:30 AM. */
  shift?: "day" | "night" | "morning" | "";
  exit?: {
    reason: "terminated" | "contract_ended" | "resigned";
    recordedAt?: string | null;
    settlement?: HrFileRef | null;
  } | null;
  hrProfile?: HrProfile;
};

export type HrLoanRepayment = {
  entryId: string;
  voucherNo: string;
  date: string;
  amount: number;
  note?: string;
};

export type HrLoan = {
  entryId: string;
  voucherNo: string;
  issuedOn: string;
  amount: number;
  note?: string;
  repayments?: HrLoanRepayment[];
};

export type HrFine = {
  entryId: string;
  date: string;
  amount: number;
  reason: string;
};

export type HrProfile = {
  visaApplicationYear?: number;
  visaCost?: number;
  visaNumber?: string;
  visaDetails?: string;
  visaExpiry?: string;
  visaDesignation?: string;
  visaName?: string;
  basicSalary?: number;
  overtimeSalary?: number;
  otherBenefits?: number;
  totalSalary?: number;
  sundayAllowance?: number;
  foodServed?: boolean;
  productionWorker?: boolean;
  productionEmployeeId?: string;
  loans?: HrLoan[];
  fines?: HrFine[];
  salarySlips?: Array<{
    year: number;
    month: number;
    file?: HrFileRef | null;
  }>;
  salaryIncrements?: Array<{
    entryId?: string;
    effectiveDate: string;
    amount: number;
    previousSalary?: number;
    notes?: string;
    applied?: boolean;
  }>;
  company?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportCopy?: HrFileRef | null;
  eidNumber?: string;
  eidExpiry?: string;
  eidCopy?: HrFileRef | null;
  visaCopy?: HrFileRef | null;
  photo?: HrFileRef | null;
  insuranceExpiry?: string;
  insuranceCopy?: HrFileRef | null;
  employmentContractCopy?: HrFileRef | null;
  employmentContractCopy2?: HrFileRef | null;
  offerLetter?: HrFileRef | null;
  sharjahPermitExpiry?: string;
  sharjahPermitCopy?: HrFileRef | null;
};

export async function getHrStaffMember(userId: string, id: string) {
  return request<HrStaff>(
    `/admin/hr/${id}?userId=${encodeURIComponent(userId)}`,
  );
}

export async function updateHrStaff(
  adminUserId: string,
  id: string,
  hrProfile: Record<string, unknown>,
  options?: { enforceDocuments?: boolean; scope?: "stl" | "shmp" },
) {
  return request<HrStaff>(`/admin/hr/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      userId: adminUserId,
      hrProfile,
      enforceDocuments: options?.enforceDocuments === true,
      scope: options?.scope,
    }),
  });
}

export async function uploadHrFile(adminUserId: string, file: File) {
  const body = new FormData();
  body.set("userId", adminUserId);
  body.set("file", file);
  return request<HrFileRef>("/admin/hr/files", { method: "POST", body });
}

export async function createHrStaff(
  adminUserId: string,
  payload: {
    scope: "stl" | "shmp";
    email?: string;
    mobileNumber?: string;
    joiningDate: string;
    hrProfile: Record<string, unknown>;
    linkedUserId?: string;
    biometricUserId?: string;
    shift?: "day" | "night" | "";
  },
) {
  return request<HrStaff>("/admin/hr/staff", {
    method: "POST",
    body: JSON.stringify({ userId: adminUserId, ...payload }),
  });
}

export async function getHrStaffRecord(adminUserId: string, id: string) {
  return request<HrStaff>(
    `/admin/hr/staff/${id}?userId=${encodeURIComponent(adminUserId)}`,
  );
}

export async function recordHrStaffExit(
  adminUserId: string,
  id: string,
  payload: {
    reason: "terminated" | "contract_ended" | "resigned";
    settlement: HrFileRef;
  },
) {
  return request<HrStaff>(`/admin/hr/staff/${encodeURIComponent(id)}/exit`, {
    method: "POST",
    body: JSON.stringify({
      userId: adminUserId,
      reason: payload.reason,
      settlement: {
        key: payload.settlement.key,
        fileName: payload.settlement.fileName,
        contentType: payload.settlement.contentType || "",
      },
    }),
  });
}

export async function deleteHrStaff(adminUserId: string, id: string) {
  return request<{ ok: true }>(
    `/admin/hr/staff/${encodeURIComponent(id)}?userId=${encodeURIComponent(adminUserId)}`,
    { method: "DELETE" },
  );
}

export async function updateHrStaffShift(
  adminUserId: string,
  id: string,
  shift: "day" | "night" | "",
) {
  return request<HrStaff>(`/admin/hr/staff/${id}`, {
    method: "PUT",
    body: JSON.stringify({ userId: adminUserId, shift, shiftOnly: true }),
  });
}

export async function updateHrStaffRecord(
  adminUserId: string,
  id: string,
  payload: {
    hrProfile: Record<string, unknown>;
    email?: string;
    mobileNumber?: string;
    joiningDate?: string;
    linkedUserId?: string | null;
    biometricUserId?: string;
    shift?: "day" | "night" | "";
    enforceDocuments?: boolean;
  },
) {
  return request<HrStaff>(`/admin/hr/staff/${id}`, {
    method: "PUT",
    body: JSON.stringify({ userId: adminUserId, ...payload }),
  });
}

export async function getHrLinkCandidates(
  adminUserId: string,
  scope: "stl" | "shmp",
  except?: string,
) {
  const qs = new URLSearchParams({ userId: adminUserId, scope });
  if (except) qs.set("except", except);
  return request<{
    users: Array<{ id: string; name: string; email: string; role: string }>;
  }>(`/admin/hr/link-candidates?${qs}`);
}

function hrLedgerRoot(kind?: "staff" | "employee") {
  return kind === "employee" ? "employees" : "staff";
}

export async function issueHrLoan(
  adminUserId: string,
  staffId: string,
  payload: { amount: number; issuedOn: string; note?: string },
  kind?: "staff" | "employee",
) {
  return request<HrStaff>(`/admin/hr/${hrLedgerRoot(kind)}/${encodeURIComponent(staffId)}/loans`, {
    method: "POST",
    body: JSON.stringify({ userId: adminUserId, ...payload }),
  });
}

export async function repayHrLoan(
  adminUserId: string,
  staffId: string,
  loanId: string,
  payload: { amount: number; date: string; note?: string },
  kind?: "staff" | "employee",
) {
  return request<HrStaff>(
    `/admin/hr/${hrLedgerRoot(kind)}/${encodeURIComponent(staffId)}/loans/${encodeURIComponent(loanId)}/repayments`,
    {
      method: "POST",
      body: JSON.stringify({ userId: adminUserId, ...payload }),
    },
  );
}

export async function deleteHrLoan(
  adminUserId: string,
  staffId: string,
  loanId: string,
  kind?: "staff" | "employee",
) {
  return request<HrStaff>(
    `/admin/hr/${hrLedgerRoot(kind)}/${encodeURIComponent(staffId)}/loans/${encodeURIComponent(loanId)}?userId=${encodeURIComponent(adminUserId)}`,
    { method: "DELETE" },
  );
}

export async function deleteHrLoanRepayment(
  adminUserId: string,
  staffId: string,
  loanId: string,
  repaymentId: string,
  kind?: "staff" | "employee",
) {
  return request<HrStaff>(
    `/admin/hr/${hrLedgerRoot(kind)}/${encodeURIComponent(staffId)}/loans/${encodeURIComponent(loanId)}/repayments/${encodeURIComponent(repaymentId)}?userId=${encodeURIComponent(adminUserId)}`,
    { method: "DELETE" },
  );
}

export async function addHrFine(
  adminUserId: string,
  staffId: string,
  payload: { amount: number; date: string; reason: string },
  kind?: "staff" | "employee",
) {
  return request<HrStaff>(`/admin/hr/${hrLedgerRoot(kind)}/${encodeURIComponent(staffId)}/fines`, {
    method: "POST",
    body: JSON.stringify({ userId: adminUserId, ...payload }),
  });
}

export async function deleteHrFine(
  adminUserId: string,
  staffId: string,
  fineId: string,
  kind?: "staff" | "employee",
) {
  return request<HrStaff>(
    `/admin/hr/${hrLedgerRoot(kind)}/${encodeURIComponent(staffId)}/fines/${encodeURIComponent(fineId)}?userId=${encodeURIComponent(adminUserId)}`,
    { method: "DELETE" },
  );
}

export async function getEmployeeHr(adminUserId: string, id: string) {
  return request<HrStaff>(
    `/admin/hr/employees/${id}?userId=${encodeURIComponent(adminUserId)}`,
  );
}

export async function updateEmployeeHr(
  adminUserId: string,
  id: string,
  hrProfile: Record<string, unknown>,
) {
  return request<HrStaff>(`/admin/hr/employees/${id}`, {
    method: "PUT",
    body: JSON.stringify({
      userId: adminUserId,
      hrProfile,
      enforceDocuments: true,
      scope: "shmp",
    }),
  });
}

export async function addHrIncrement(
  adminUserId: string,
  id: string,
  payload: {
    amount: number;
    effectiveDate?: string;
    notes?: string;
    setAsBasic?: boolean;
    scope?: "stl" | "shmp";
  },
) {
  return request<HrStaff>(`/admin/hr/${id}/increments`, {
    method: "POST",
    body: JSON.stringify({ userId: adminUserId, ...payload }),
  });
}

export async function addHrStaffIncrement(
  adminUserId: string,
  id: string,
  payload: {
    amount: number;
    effectiveDate?: string;
    notes?: string;
    setAsBasic?: boolean;
    scope?: "stl" | "shmp";
  },
) {
  return request<HrStaff>(`/admin/hr/staff/${id}/increments`, {
    method: "POST",
    body: JSON.stringify({ userId: adminUserId, ...payload }),
  });
}

export async function deleteHrIncrement(adminUserId: string, id: string, entryId: string) {
  const qs = new URLSearchParams({ userId: adminUserId });
  return request<HrStaff>(
    `/admin/hr/${encodeURIComponent(id)}/increments/${encodeURIComponent(entryId)}?${qs}`,
    { method: "DELETE" },
  );
}

export async function deleteHrStaffIncrement(adminUserId: string, id: string, entryId: string) {
  const qs = new URLSearchParams({ userId: adminUserId });
  return request<HrStaff>(
    `/admin/hr/staff/${encodeURIComponent(id)}/increments/${encodeURIComponent(entryId)}?${qs}`,
    { method: "DELETE" },
  );
}

export type DriverDeliveryStop = {
  orderId: string;
  invoiceNo?: string;
  sequence: number;
  storeName: string;
  address: string;
  cartons: number;
  vehicle?: string;
  status?: string;
  completed?: boolean;
  completedAt?: string | null;
  scheduledAt?: string;
  mapsUrl?: string | null;
  location?: { lat: number; lng: number } | null;
  proofOfDelivery?: {
    fileName?: string;
    contentType?: string;
    uploadedAt?: string | null;
    hasFile?: boolean;
  } | null;
  source?: "stl" | "shmp" | string;
};

export type DriverDeliveriesPayload = {
  driver: {
    id: string | null;
    name: string;
    phoneNo?: string;
    scope?: string;
    vehicleId?: string | null;
    vehicleNumber?: string | null;
  };
  deliveries: DriverDeliveryStop[];
  now?: string;
};

export async function getDriverDeliveriesToday(opts: {
  driverId?: string;
  driver?: string;
  date?: string;
  scope?: string;
}) {
  const qs = new URLSearchParams();
  if (opts.driverId) qs.set("driverId", opts.driverId);
  if (opts.driver) qs.set("driver", opts.driver);
  if (opts.date) qs.set("date", opts.date);
  if (opts.scope) qs.set("scope", opts.scope);
  return request<DriverDeliveriesPayload>(`/driver/today?${qs}`);
}

export async function getMyDriverDeliveries(opts?: { date?: string }) {
  const qs = new URLSearchParams();
  if (opts?.date) qs.set("date", opts.date);
  const suffix = qs.toString() ? `?${qs}` : "";
  return request<DriverDeliveriesPayload>(`/driver/me/deliveries${suffix}`);
}

export async function completeDriverDelivery(orderId: string, photo: File) {
  const body = new FormData();
  body.append("photo", photo);
  return request<{
    ok: boolean;
    orderId: string;
    status: string;
    deliveredAt?: string;
    proofOfDelivery?: DriverDeliveryStop["proofOfDelivery"];
  }>(`/driver/deliveries/${encodeURIComponent(orderId)}/complete`, {
    method: "POST",
    body,
  });
}

export function driverPodPath(orderId: string) {
  return `/driver/pod/${encodeURIComponent(orderId)}`;
}

export type PortalLeaveEntitlement = { annual: number; sick: number };

async function siteJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("x-stl-client", "web");
  const user = getStoredAuth();
  const sentToken = Boolean(user?.token);
  if (user?.token) {
    headers.set("Authorization", user.token);
    headers.set("auth-token", user.token);
  }
  const res = await fetch(path, {
    ...options,
    cache: "no-store",
    headers,
  });
  if (sentToken) noteRejectedSession(res.status);
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(
      describeApiError(body, text || res.statusText || "Request failed"),
      res.status,
    );
  }
  return body as T;
}

export async function getPortalLeaveEntitlements(userIds: string[]) {
  const ids = userIds.filter(Boolean);
  if (ids.length === 0) return {} as Record<string, PortalLeaveEntitlement>;
  const data = await siteJson<{
    entitlements?: Record<string, PortalLeaveEntitlement>;
  }>(`/api/admin/leave-entitlements?ids=${encodeURIComponent(ids.join(","))}`);
  return data.entitlements || {};
}

export async function savePortalLeaveEntitlements(payload: {
  userIds: string[];
  annualLeaveDays: number;
  sickLeaveDays: number;
}) {
  return siteJson<{ updated: number }>("/api/admin/leave-entitlements", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type BiometricDeviceRow = {
  devId: string;
  name: string;
  firmware: string;
  lastSeenAt: string | null;
  online: boolean;
};

export type BiometricUnmappedPunch = {
  id: string;
  devId: string;
  deviceUserId: string;
  verifyMode: number | null;
  verifyModeLabel: string | null;
  ioMode: number | null;
  punchTime: string | null;
  receivedAt: string | null;
  status: string;
};

export type BiometricAssignKind = "employee" | "staff" | "user";

export async function getBiometricDevices(portal?: "stl" | "shmp") {
  const qs = portal ? `?portal=${encodeURIComponent(portal)}` : "";
  return request<{ devices: BiometricDeviceRow[] }>(`/api/biometric/devices${qs}`);
}

export async function getBiometricUnmappedPunches() {
  return request<{ punches: BiometricUnmappedPunch[] }>(
    "/api/biometric/unmapped-punches",
  );
}

export async function assignBiometricId(payload: {
  kind: BiometricAssignKind;
  id: string;
  biometricUserId: string;
}) {
  return request<{
    kind: BiometricAssignKind;
    id: string;
    name: string;
    biometricUserId: string | null;
  }>("/api/biometric/assign", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
