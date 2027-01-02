import { describeApiError } from "./api-error-message";
import { getStoredAuth } from "./auth";
import { noteRejectedSession } from "./session";
import { isShmpBoardInvoice } from "./shmp-orders";
import type { ShmpProductionLog } from "./shmp-production";
import type { ProductArtworkFile } from "./types";

export type { ShmpProductionLog };

const API_BASE =
  typeof window === "undefined"
    ? process.env.NEXT_PUBLIC_API_BASE ||
      "https://stl-api-testing.herokuapp.com"
    : "/stl-api";

async function shmpRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const user = getStoredAuth();
  const sentToken = Boolean(user?.token);
  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(init.headers as Record<string, string>),
  };
  if (isFormData) {
    delete headers["Content-Type"];
  }
  headers["x-stl-client"] = "web";
  if (user?.token) {
    headers.Authorization = user.token;
    headers["auth-token"] = user.token;
  }
  const res = await fetch(`${API_BASE}/shmp${path}`, {
    ...init,
    cache: init.cache ?? "no-store",
    headers,
  });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    if (sentToken) noteRejectedSession(res.status);
    throw new Error(describeApiError(body, `Request failed (${res.status})`));
  }
  return body as T;
}

export type ShmpStaffCounts = {
  present: number;
  absent: number;
  leave: number;
  holiday: number;
  half_day: number;
};

export type ShmpCategoryValue = {
  _id?: string | null;
  categoryName?: string;
  value?: number;
  qty?: number;
};

export type ShmpDashboardSummary = {
  from?: string;
  to?: string;
  totalSalesValue?: number;
  totalDeliveryValue?: number;
  totalReadyQty?: number;
  staff?: ShmpStaffCounts;
  staffToday?: ShmpStaffCounts;
  staffMtd?: ShmpStaffCounts;
  salesValueByCategory?: ShmpCategoryValue[];
  deliveryValueByCategory?: ShmpCategoryValue[];
  productionReady?: Array<{
    orderId?: string;
    invoiceNo?: string;
    productId?: string;
    productName?: string | null;
    itemRef?: string | null;
    produced?: number;
    delivered?: number;
    ready?: number;
  }>;
  productionTotals?: { produced?: number; packaged?: number };
};

export const shmpDashboard = (params?: {
  companyId?: string;
  from?: string;
  to?: string;
  signal?: AbortSignal;
  fresh?: boolean;
  /** Today headcount and cartons ready, without category sales rollups. */
  lite?: boolean;
}) => {
  const q = new URLSearchParams();
  if (params?.companyId) q.set("companyId", params.companyId);
  if (params?.from) q.set("from", params.from);
  if (params?.to) q.set("to", params.to);
  if (params?.fresh) q.set("fresh", "1");
  if (params?.lite) q.set("lite", "1");
  const qs = q.toString();
  return shmpRequest<ShmpDashboardSummary>(
    `/dashboard/summary${qs ? `?${qs}` : ""}`,
    params?.signal ? { signal: params.signal } : {},
  );
};

export const shmpEmployees = (
  companyId?: string,
  extra?: Record<string, string>,
) => {
  const params = new URLSearchParams(extra || {});
  if (companyId) params.set("companyId", companyId);
  const qs = params.toString();
  return shmpRequest<unknown[]>(`/employees${qs ? `?${qs}` : ""}`);
};

export const shmpEmployee = (id: string) =>
  shmpRequest<unknown>(`/employees/${id}`);

export const shmpCreateEmployee = (body: Record<string, unknown>) =>
  shmpRequest("/employees", { method: "POST", body: JSON.stringify(body) });

export const shmpUpdateEmployee = (
  id: string,
  body: Record<string, unknown>,
) =>
  shmpRequest(`/employees/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

/** Soft-remove a worker (list endpoints filter isActive !== false). */
export const shmpDeactivateEmployee = (id: string) =>
  shmpUpdateEmployee(id, { isActive: false });

export const shmpEmployeeLeaveBalance = (id: string, year?: number) =>
  shmpRequest<Record<string, unknown>>(
    `/employees/${id}/leave-balance${year ? `?year=${year}` : ""}`,
  );

export const shmpSetLeaveEntitlement = (
  id: string,
  body: {
    annualLeaveEntitlement?: number;
    sickLeaveEntitlement?: number;
    year?: number;
  },
) =>
  shmpRequest(`/employees/${id}/leave-entitlement`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const shmpShifts = (companyId?: string) =>
  shmpRequest<unknown[]>(
    `/shifts${companyId ? `?companyId=${companyId}` : ""}`,
  );

export const shmpCreateShift = (body: Record<string, unknown>) =>
  shmpRequest("/shifts", { method: "POST", body: JSON.stringify(body) });

export const shmpOpenShift = (body: {
  companyId: string;
  shiftId: string;
  date: string;
}) =>
  shmpRequest("/shifts/instances/open", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpCloseShift = (id: string) =>
  shmpRequest(`/shifts/instances/${id}/close`, { method: "POST", body: "{}" });

export type ShmpAttendanceRow = {
  _id?: string;
  status?: string;
  date?: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  leaveType?: string;
  source?: string;
  remarks?: string;
  shift?: { _id?: string; name?: string } | string | null;
  employee?: { _id?: string; name?: string; designation?: string } | string;
  user?: { _id?: string; name?: string; role?: string } | string;
  staff?: { _id?: string; name?: string; role?: string } | string;
};

export const shmpAttendance = (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  return shmpRequest<ShmpAttendanceRow[]>(`/attendance?${q}`);
};

export const shmpPresentStaff = (params: {
  companyId?: string;
  date?: string;
  shiftId?: string;
}) => {
  const q = new URLSearchParams();
  if (params.companyId) q.set("companyId", params.companyId);
  if (params.date) q.set("date", params.date);
  if (params.shiftId) q.set("shiftId", params.shiftId);
  return shmpRequest(`/attendance/present?${q}`);
};

export type ShmpPresentTodayRow = {
  kind: "worker" | "portal" | "staff";
  _id: string;
  personId?: string;
  name: string;
  role: string;
  designation?: string;
  status: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  source?: string;
  /** day or morning is the 5:30 AM shift. night is 5:30 PM. */
  shift?: string;
};

/** Present workers and supervisor check-ins for today (admins and sales excluded). */
export const shmpPresentToday = (params?: { companyId?: string; date?: string }) => {
  const q = new URLSearchParams();
  if (params?.companyId) q.set("companyId", params.companyId);
  if (params?.date) q.set("date", params.date);
  const qs = q.toString();
  return shmpRequest<ShmpPresentTodayRow[]>(
    `/attendance/present-today${qs ? `?${qs}` : ""}`,
  );
};

export const shmpImportAttendance = (body: Record<string, unknown>) =>
  shmpRequest("/attendance/import", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpOverrideAttendance = (body: Record<string, unknown>) =>
  shmpRequest("/attendance/override", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpProductionDashboard = (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  return shmpRequest(`/production/dashboard?${q}`);
};

export const shmpProductionEntries = (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  return shmpRequest(`/production/entries?${q}`);
};

export const shmpCreateProductionEntry = (body: Record<string, unknown>) =>
  shmpRequest("/production/entries", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpSubmitProductionEntry = (id: string) =>
  shmpRequest(`/production/entries/${id}/submit`, {
    method: "POST",
    body: "{}",
  });

export type RmMaterial = {
  _id: string;
  name: string;
  code: string;
  kind?: "Carton" | "Label" | "Other" | string;
  unit?: string;
  balance?: number;
  currentPrice?: number;
};

export type RmLedgerEntry = {
  _id: string;
  type: string;
  quantity: number;
  unitPrice?: number;
  supplierName?: string;
  invoiceNo?: string;
  receiptDate?: string;
  createdAt?: string;
  remarks?: string;
  material?: { name?: string; code?: string; kind?: string };
  order?: { _id?: string; tempOrderInvoiceNo?: string } | string | null;
  product?: { itemName?: string; itemRef?: string } | string | null;
  createdBy?: { name?: string } | string | null;
  approvedBy?: { name?: string } | string | null;
};

export type RmUsageLine = {
  materialId: string;
  kind: string;
  name: string;
  code?: string;
  qtyPerCarton: number;
  quantity: number;
  balance?: number;
};

export type PackagingNeedLine = {
  itemId: string;
  kind: string;
  name: string;
  itemNumber: string;
  quantityEach: number;
  quantity: number;
  balance?: number;
};

export type RmUsage = {
  cartonQty: number;
  lines: RmUsageLine[];
  packaging?: PackagingNeedLine[];
  missingSetup: boolean;
  blockers?: string[];
};

export type RmApproval = {
  _id: string;
  status: string;
  cartonQty: number;
  createdAt?: string;
  rejectReason?: string;
  order?: { _id?: string; tempOrderInvoiceNo?: string } | string | null;
  product?: { itemName?: string; itemRef?: string } | string | null;
  requestedBy?: { name?: string } | string | null;
  approvedBy?: { name?: string } | string | null;
  workers?: Array<{
    cartonQty?: number;
    employee?: { name?: string } | string | null;
  }>;
  requirement?: RmUsage;
};

export const shmpRmMaterials = (companyId?: string) =>
  shmpRequest<RmMaterial[]>(
    `/rm/materials${companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""}`,
  );

export const shmpCreateMaterial = (body: Record<string, unknown>) =>
  shmpRequest("/rm/materials", { method: "POST", body: JSON.stringify(body) });

export const shmpUpdateMaterial = (id: string, body: Record<string, unknown>) =>
  shmpRequest(`/rm/materials/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const shmpStockIn = (body: Record<string, unknown>) =>
  shmpRequest("/rm/stock-in", { method: "POST", body: JSON.stringify(body) });

export const shmpIssueRm = (body: Record<string, unknown>) =>
  shmpRequest("/rm/issue", { method: "POST", body: JSON.stringify(body) });

export const shmpRmLedger = (companyId?: string) =>
  shmpRequest<RmLedgerEntry[]>(
    `/rm/ledger${companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""}`,
  );

export const shmpRmApprovals = (status = "pending") =>
  shmpRequest<RmApproval[]>(
    `/rm/approvals?status=${encodeURIComponent(status)}`,
  );

export const shmpApproveRm = (id: string) =>
  shmpRequest(`/rm/approvals/${id}/approve`, {
    method: "POST",
    body: "{}",
  });

export const shmpRejectRm = (id: string, reason: string) =>
  shmpRequest(`/rm/approvals/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const shmpOrderItemRmUsage = (
  orderId: string,
  productId: string,
  cartonQty: number,
) =>
  shmpRequest<RmUsage>(
    `/orders/${orderId}/items/${productId}/rm-usage?cartonQty=${encodeURIComponent(String(cartonQty))}`,
  );

export const shmpBom = (productId: string) =>
  shmpRequest(`/rm/bom/${productId}`);

export const shmpSaveBom = (body: Record<string, unknown>) =>
  shmpRequest("/rm/bom", { method: "POST", body: JSON.stringify(body) });

export const shmpExpectedRm = (orderId: string) =>
  shmpRequest(`/rm/expected/${orderId}`);

export type PackStockCounts = {
  labels: number;
  cartons: number;
  boxes: number;
};

export type PackStockProduct = PackStockCounts & {
  _id: string;
  itemName?: string;
  itemRef?: string;
  packingLabels?: number;
  packingInners?: number;
};

export type PackStockSummary = {
  totals: PackStockCounts;
  products: PackStockProduct[];
};

export type PackStockLedgerEntry = {
  _id: string;
  direction: "in" | "out";
  labels: number;
  cartons: number;
  boxes: number;
  source?: string;
  remarks?: string;
  receiptDate?: string;
  createdAt?: string;
  order?: { tempOrderInvoiceNo?: string } | string | null;
  createdBy?: { name?: string } | string | null;
};

export type PackStockLedger = {
  balance: PackStockCounts;
  entries: PackStockLedgerEntry[];
};

export const shmpPackStock = (companyId?: string) =>
  shmpRequest<PackStockSummary>(
    `/rm/pack-stock${companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""}`,
  );

export const shmpPackStockLedger = (productId: string) =>
  shmpRequest<PackStockLedger>(`/rm/pack-stock/${encodeURIComponent(productId)}/ledger`);

export type PackStockUsageEntry = PackStockLedgerEntry & {
  product?: { itemName?: string; itemRef?: string } | string | null;
  packaging?: {
    name?: string;
    itemNumber?: string;
    kind?: string;
    quantity?: number;
  };
};

export const shmpPackStockUsage = (companyId?: string) =>
  shmpRequest<PackStockUsageEntry[]>(
    `/rm/pack-stock/usage${companyId ? `?companyId=${encodeURIComponent(companyId)}` : ""}`,
  );

export type PackagingKind = "carton" | "label" | "box";

export type PackagingPurchaseRecord = {
  _id: string;
  supplierName: string;
  purchasePrice: number;
  quantity: number;
  purchaseDate?: string;
  createdAt?: string;
};

export type PackagingItemRecord = {
  _id: string;
  kind: PackagingKind;
  name: string;
  itemNumber: string;
  lengthMm?: number;
  breadthMm?: number;
  heightMm?: number;
  ply?: string;
  sellingPrice?: number;
  paperType?: string;
  gsm?: string;
  boxType?: string;
  boxSize?: string;
  bladeType?: string;
  artwork?: ProductArtworkFile[];
  balance?: number;
  latestPurchase?: PackagingPurchaseRecord | null;
};

export type PackagingOptionRecord = {
  _id: string;
  field: string;
  value: string;
};

export type PackagingProductMap = {
  _id?: string;
  itemId: string;
  quantity: number;
  kind: PackagingKind;
  name: string;
  itemNumber: string;
};

export type PackagingLedgerRow = {
  _id: string;
  direction: "in" | "out";
  quantity: number;
  source?: string;
  remarks?: string;
  receiptDate?: string;
  createdAt?: string;
  order?: { tempOrderInvoiceNo?: string } | string | null;
  product?: { itemName?: string; itemRef?: string } | string | null;
  createdBy?: { name?: string } | string | null;
};

export type PackagingDetail = {
  item: PackagingItemRecord;
  balance: number;
  purchases: PackagingPurchaseRecord[];
  ledger: PackagingLedgerRow[];
  usedBy: Array<{
    productId: string;
    itemName: string;
    itemRef: string;
    quantity: number;
  }>;
};

export type PackagingUsageEntry = {
  _id: string;
  quantity: number;
  source?: string;
  remarks?: string;
  receiptDate?: string;
  createdAt?: string;
  item?: { name?: string; itemNumber?: string; kind?: PackagingKind } | string | null;
  product?: { itemName?: string; itemRef?: string } | string | null;
  order?: { tempOrderInvoiceNo?: string } | string | null;
  createdBy?: { name?: string } | string | null;
};

function packagingQuery(companyId?: string, extra?: Record<string, string>) {
  const params = new URLSearchParams();
  if (companyId) params.set("companyId", companyId);
  for (const [key, value] of Object.entries(extra || {})) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const shmpPackagingItems = (companyId: string, kind?: PackagingKind) =>
  shmpRequest<PackagingItemRecord[]>(
    `/rm/packaging/items${packagingQuery(companyId, kind ? { kind } : undefined)}`,
  );

export const shmpPackagingItem = (id: string) =>
  shmpRequest<PackagingDetail>(`/rm/packaging/items/${encodeURIComponent(id)}`);

export const shmpCreatePackagingItem = (body: Record<string, unknown>) =>
  shmpRequest<PackagingDetail>("/rm/packaging/items", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpUpdatePackagingItem = (id: string, body: Record<string, unknown>) =>
  shmpRequest<PackagingDetail>(`/rm/packaging/items/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const shmpDeletePackagingItem = (id: string) =>
  shmpRequest<{ deleted: boolean }>(`/rm/packaging/items/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

export const shmpPackagingOptions = (companyId: string, field: string) =>
  shmpRequest<PackagingOptionRecord[]>(
    `/rm/packaging/options${packagingQuery(companyId, { field })}`,
  );

export const shmpAddPackagingOption = (body: {
  companyId: string;
  field: string;
  value: string;
}) =>
  shmpRequest<{ field: string; value: string }>("/rm/packaging/options", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpPackagingPurchase = (id: string, body: Record<string, unknown>) =>
  shmpRequest<PackagingDetail>(`/rm/packaging/items/${encodeURIComponent(id)}/purchases`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpPackagingAdjust = (id: string, body: Record<string, unknown>) =>
  shmpRequest<PackagingDetail>(`/rm/packaging/items/${encodeURIComponent(id)}/adjustments`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpSetPackagingUsage = (
  id: string,
  products: Array<{ productId: string; quantity: number }>,
) =>
  shmpRequest<PackagingDetail>(`/rm/packaging/items/${encodeURIComponent(id)}/usage`, {
    method: "PUT",
    body: JSON.stringify({ products }),
  });

export const shmpPackagingMaps = (productId: string) =>
  shmpRequest<PackagingProductMap[]>(
    `/rm/packaging/products/${encodeURIComponent(productId)}/maps`,
  );

export const shmpPackagingUsage = (companyId?: string) =>
  shmpRequest<PackagingUsageEntry[]>(
    `/rm/packaging/usage${packagingQuery(companyId)}`,
  );

type ArtworkPresign = {
  uploadUrl?: string;
  key?: string;
  fileName?: string;
  contentType?: string;
  headers?: Record<string, string>;
};

export async function uploadPackagingArtwork(itemId: string, file: File) {
  const intent = await shmpRequest<ArtworkPresign>(
    `/rm/packaging/items/${encodeURIComponent(itemId)}/artwork/presign`,
    {
      method: "POST",
      body: JSON.stringify({ fileName: file.name, size: file.size }),
    },
  );
  const uploadUrl = String(intent.uploadUrl || "").trim();
  const key = String(intent.key || "").trim();
  const fileName = String(intent.fileName || file.name).trim();
  const contentType = String(intent.contentType || "").trim();
  if (!uploadUrl || !key || !contentType) {
    throw new Error("Artwork upload could not be prepared");
  }
  const putHeaders = new Headers();
  const signedHeaders =
    intent.headers && typeof intent.headers === "object" ? intent.headers : {};
  for (const [header, value] of Object.entries(signedHeaders)) {
    if (value) putHeaders.set(header, String(value));
  }
  if (!putHeaders.has("Content-Type")) putHeaders.set("Content-Type", contentType);
  if (!putHeaders.has("x-amz-server-side-encryption")) {
    putHeaders.set("x-amz-server-side-encryption", "AES256");
  }
  let putRes: Response;
  try {
    putRes = await fetch(uploadUrl, { method: "PUT", body: file, headers: putHeaders });
  } catch {
    throw new Error(
      "Could not upload artwork to storage. If this keeps failing, S3 CORS may need PUT from this site.",
    );
  }
  if (!putRes.ok) throw new Error(`Artwork storage upload failed (${putRes.status})`);
  return shmpRequest<{ artwork: ProductArtworkFile[] }>(
    `/rm/packaging/items/${encodeURIComponent(itemId)}/artwork/confirm`,
    {
      method: "POST",
      body: JSON.stringify({ key, fileName, contentType, size: file.size }),
    },
  );
}

export function deletePackagingArtwork(itemId: string, index: number) {
  return shmpRequest<{ artwork: ProductArtworkFile[] }>(
    `/rm/packaging/items/${encodeURIComponent(itemId)}/artwork/delete`,
    {
      method: "POST",
      body: JSON.stringify({ index }),
    },
  );
}

export const shmpPackStockMove = (body: {
  companyId?: string;
  productId: string;
  direction: "in" | "out";
  labels: number;
  cartons: number;
  boxes: number;
  remarks?: string;
  receiptDate?: string;
}) =>
  shmpRequest<{ balance: PackStockCounts }>("/rm/pack-stock", {
    method: "POST",
    body: JSON.stringify(body),
  });

export type ShmpOrderProgress = {
  totalItems?: number;
  doneItems?: number;
  progressPct?: number;
  ordered?: number;
  completed?: number;
  remaining?: number;
};

export async function downloadShmpOrderInvoice(orderId: string, fileName: string) {
  const user = getStoredAuth();
  const sentToken = Boolean(user?.token);
  const headers: Record<string, string> = {};
  if (user?.token) {
    headers.Authorization = user.token;
    headers["auth-token"] = user.token;
  }
  const res = await fetch(
    `${API_BASE}/shmp/orders/${encodeURIComponent(orderId)}/invoice`,
    { cache: "no-store", headers },
  );
  if (!res.ok) {
    const text = await res.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    if (sentToken) noteRejectedSession(res.status);
    throw new Error(describeApiError(body, `Request failed (${res.status})`));
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const name = fileName.trim() || "invoice.xlsx";
  anchor.href = url;
  anchor.download = name.toLowerCase().endsWith(".xlsx") ? name : `${name}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function downloadShmpOrderBarcodes(
  orderId: string,
  fileName: string,
  productId?: string,
) {
  const user = getStoredAuth();
  const sentToken = Boolean(user?.token);
  const headers: Record<string, string> = {};
  if (user?.token) {
    headers.Authorization = user.token;
    headers["auth-token"] = user.token;
  }
  const query = productId
    ? `?productId=${encodeURIComponent(productId)}`
    : "";
  const res = await fetch(
    `${API_BASE}/shmp/orders/${encodeURIComponent(orderId)}/barcodes${query}`,
    { cache: "no-store", headers },
  );
  if (!res.ok) {
    const text = await res.text();
    let body: unknown = text;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    if (sentToken) noteRejectedSession(res.status);
    throw new Error(describeApiError(body, `Request failed (${res.status})`));
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const name = fileName.trim() || "barcodes.pdf";
  anchor.href = url;
  anchor.download = name.toLowerCase().endsWith(".pdf") ? name : `${name}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export const shmpOrders = async (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  const qs = q.toString();
  const data = await shmpRequest(qs ? `/orders?${qs}` : "/orders");
  if (!Array.isArray(data)) return [];
  return data.filter((row) =>
    isShmpBoardInvoice(
      row && typeof row === "object"
        ? (row as { tempOrderInvoiceNo?: unknown }).tempOrderInvoiceNo
        : "",
    ),
  );
};

const orderDetailCache = new Map<string, unknown>();

export function cachedShmpOrderDetail(id: string) {
  return orderDetailCache.get(id);
}

export const shmpOrderDetail = async (
  id: string,
  params?: Record<string, string>,
) => {
  const qs = new URLSearchParams(params || {}).toString();
  const data = await shmpRequest(`/orders/${id}${qs ? `?${qs}` : ""}`);
  orderDetailCache.set(id, data);
  return data;
};

export const shmpSendToProduction = (id: string) =>
  shmpRequest(`/orders/${id}/send-to-production`, {
    method: "POST",
    body: "{}",
  });

export const shmpStartOrder = (id: string) =>
  shmpRequest(`/orders/${id}/start`, {
    method: "POST",
    body: "{}",
  });

export const shmpCancelOrder = (id: string) =>
  shmpRequest(`/orders/${id}/cancel`, {
    method: "POST",
    body: "{}",
  });

export const shmpAssignOrderItem = (
  orderId: string,
  productId: string,
  body: {
    workers: Array<{
      employeeId: string;
      cartonQty: number;
      designation?: string;
    }>;
    shiftId?: string;
    companyId?: string;
  },
) =>
  shmpRequest<{ rmRequestError?: string | null }>(
    `/orders/${orderId}/items/${productId}/assign`,
    {
      method: "POST",
      body: JSON.stringify(body),
    },
  );

export const shmpMarkOrderItemDone = (orderId: string, productId: string) =>
  shmpRequest(`/orders/${orderId}/items/${productId}/done`, {
    method: "POST",
    body: "{}",
  });

/** Admin-only: set completed quantities on order lines. */
export const shmpSetCompletedQty = (
  id: string,
  lines: Array<{ productId: string; completedQty: number }>,
) =>
  shmpRequest(`/orders/${id}/completed-qty`, {
    method: "PUT",
    body: JSON.stringify({ lines }),
  });

export type ShmpProductionDashboard = {
  byDay?: unknown[];
  pendingOrdersCount?: number;
  pendingOrders?: unknown[];
  todayCartons?: number;
  todayValue?: number;
  monthCartons?: number;
  monthValue?: number;
  byWorker?: ShmpProductionLog[];
};

export type ShmpProductionLogsResponse = {
  date?: string;
  periodStart?: string;
  periodEnd?: string;
  todayCartons?: number;
  todayValue?: number;
  monthCartons?: number;
  monthValue?: number;
  logs?: ShmpProductionLog[];
};

export const shmpProductionLogs = (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  return shmpRequest<ShmpProductionLogsResponse>(`/production/logs?${q}`);
};
export const shmpDeliveries = (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  return shmpRequest(`/deliveries?${q}`);
};

export type ShmpDeliveryVehicle = {
  _id: string;
  value?: number | string;
  scope?: string;
};

export const shmpDeliveryVehicles = () =>
  shmpRequest<ShmpDeliveryVehicle[]>("/deliveries/vehicles");

export const shmpCreateDelivery = (body: {
  companyId: string;
  tempOrderId: string;
  vehicleId: string;
  lines: Array<{ productId: string; qty: number }>;
  deliveryDate?: string;
  remarks?: string;
}) =>
  shmpRequest<{
    _id?: string;
    dispatch?: { section?: "pending" | "ready" | "delivered" };
  }>("/deliveries", { method: "POST", body: JSON.stringify(body) });

export const shmpDailyDeliveryReport = (params?: Record<string, string>) => {
  const q = new URLSearchParams(params || {});
  return shmpRequest(`/deliveries/report/daily?${q}`);
};

export const shmpCostProducts = (companyId?: string) =>
  shmpRequest(
    `/costing/products${companyId ? `?companyId=${companyId}` : ""}`,
  );

export const shmpComputeCost = (productId: string) =>
  shmpRequest(`/costing/compute/${productId}`);

export const shmpSnapshotCost = (productId: string, companyId?: string) =>
  shmpRequest(`/costing/snapshot/${productId}`, {
    method: "POST",
    body: JSON.stringify({ companyId }),
  });

export const shmpReports = () => shmpRequest("/reports");

export const shmpReportRecipients = () => shmpRequest("/reports/recipients");

export const shmpSaveRecipients = (body: Record<string, unknown>) =>
  shmpRequest("/reports/recipients", {
    method: "PUT",
    body: JSON.stringify(body),
  });

/** Current SHMP access profile (environments + HR company scope). */
export const shmpAccessMe = () =>
  shmpRequest<Record<string, unknown>>("/access/me");

export type ShmpAccessRole = "Admin" | "Sales" | "Supervisor" | "LabelChecker";

export type ShmpAccessUser = {
  _id: string;
  name?: string;
  email?: string;
  role?: ShmpAccessRole | string;
  mobileNumber?: string;
  environments?: string[];
  /** Machine-issued terminal user id (e.g. device enrollment id). */
  biometricUserId?: string;
};

export const shmpAccessUsers = (role?: ShmpAccessRole) =>
  shmpRequest<ShmpAccessUser[]>(
    `/access/users${role ? `?role=${encodeURIComponent(role)}` : ""}`,
  );

export const shmpAccessUser = (id: string) =>
  shmpRequest<ShmpAccessUser>(`/access/users/${id}`);

export const shmpCreateAccessUser = (body: {
  role: ShmpAccessRole;
  name: string;
  email: string;
  password: string;
  mobileNumber?: string;
  environments?: string[];
  company?: string[];
  companyIds?: string[];
}) =>
  shmpRequest<ShmpAccessUser>("/access/users", {
    method: "POST",
    body: JSON.stringify(body),
  });

export type ShmpWorkerShift = "day" | "night" | "morning";

/** Create a factory worker (Employee, no login). */
export const shmpCreateAccessWorker = (body: {
  name: string;
  company: string;
  designation?: string;
  defaultShift?: ShmpWorkerShift;
  biometricId?: string;
  mobileNumber?: string;
  email?: string;
  annualLeaveEntitlement?: number;
  sickLeaveEntitlement?: number;
  visa?: { expiry?: string; yearsWorked?: number; number?: string };
}) =>
  shmpRequest("/access/workers", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpUpdateAccessUser = (
  id: string,
  body: Record<string, unknown>,
) =>
  shmpRequest<ShmpAccessUser>(`/access/users/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export type ShmpStorePerson = {
  _id: string;
  name?: string;
  email?: string;
};

export type ShmpStore = {
  _id: string;
  uid?: string;
  storeName?: string;
  alias?: string;
  marks?: string;
  addressLine1?: string;
  addressLine2?: string;
  addressLine3?: string;
  city?: string;
  country?: string;
  contactNumber?: string;
  trnNo?: number | string;
  tradeLicenseExpiry?: string;
  trnDocumentKey?: string;
  tradeLicenseDocumentKey?: string;
  trnDocumentUrl?: string;
  tradeLicenseDocumentUrl?: string;
  eidNumber?: string;
  eidDocumentKey?: string;
  eidDocumentFileName?: string;
  eidDocumentUrl?: string;
  salesPerson?: string | ShmpStorePerson;
  salesPersons?: Array<string | ShmpStorePerson>;
  primarySalesPersons?: Array<string | ShmpStorePerson>;
  orderBlocked?: boolean;
  environment?: string;
  companies?: string[];
};

export type ShmpStoreWriteInput = {
  storeName: string;
  marks?: string;
  alias?: string;
  contactNumber?: string;
  addressLine1?: string;
  addressLine2?: string;
  addressLine3?: string;
  city: string;
  country: string;
  uid: string;
  trnNo?: string | number;
  salesPersons: string[];
  salesPerson?: string;
  primarySalesPersons?: string[];
  location?: string;
  tradeLicenseExpiry?: string;
  companies?: string[];
  eidNumber?: string;
  trnDocument?: File | null;
  tradeLicenseDocument?: File | null;
  eidDocument?: File | null;
};

function appendStoreFormData(body: ShmpStoreWriteInput) {
  const fd = new FormData();
  const scalarKeys: Array<keyof ShmpStoreWriteInput> = [
    "storeName",
    "marks",
    "alias",
    "contactNumber",
    "addressLine1",
    "addressLine2",
    "addressLine3",
    "city",
    "country",
    "uid",
    "trnNo",
    "location",
    "tradeLicenseExpiry",
    "eidNumber",
    "salesPerson",
  ];
  for (const key of scalarKeys) {
    const value = body[key];
    if (value == null || value === "") continue;
    fd.append(key, String(value));
  }
  fd.append("salesPersons", JSON.stringify(body.salesPersons || []));
  if (Array.isArray(body.primarySalesPersons)) {
    fd.append("primarySalesPersons", JSON.stringify(body.primarySalesPersons));
  }
  if (body.companies?.length) {
    fd.append("companies", JSON.stringify(body.companies));
  }
  if (body.trnDocument) fd.append("trnDocument", body.trnDocument);
  if (body.tradeLicenseDocument) {
    fd.append("tradeLicenseDocument", body.tradeLicenseDocument);
  }
  if (body.eidDocument) fd.append("eidDocument", body.eidDocument);
  return fd;
}

export const shmpStores = () => shmpRequest<ShmpStore[]>("/stores");

export const shmpStore = (id: string) => shmpRequest<ShmpStore>(`/stores/${id}`);

export const shmpStoreSalesmen = () =>
  shmpRequest<ShmpStorePerson[]>("/stores/meta/salesmen");

export const shmpStoreDocumentUrl = (
  id: string,
  kind: "trn" | "tradeLicense" | "eid",
) =>
  shmpRequest<{ kind: string; key: string; url: string }>(
    `/stores/${id}/documents/${kind}`,
  );
export type ShmpStoreCatalogueRow = {
  productId: string;
  itemRef?: string;
  baseItemCode?: string;
  itemCode?: string;
  itemName?: string;
  sellingPrice?: number;
  company?: string | { _id?: string; name?: string; prefix?: string };
  source?: string;
  ownInventory?: boolean;
  assigned: boolean;
  storePrice: number;
  isDisplayed: boolean;
  storeItemCode?: string;
};

export const shmpStoreCatalogue = (
  storeId: string,
  params?: Record<string, string>,
) => {
  const q = new URLSearchParams(params || {});
  const qs = q.toString();
  return shmpRequest<{
    store: ShmpStore;
    products: ShmpStoreCatalogueRow[];
  }>(`/stores/${storeId}/catalogue${qs ? `?${qs}` : ""}`);
};

function storeBodyHasFiles(body: unknown): body is ShmpStoreWriteInput {
  if (!body || typeof body !== "object") return false;
  const row = body as ShmpStoreWriteInput;
  return (
    row.trnDocument instanceof File ||
    row.tradeLicenseDocument instanceof File ||
    row.eidDocument instanceof File
  );
}

export const shmpCreateStore = (body: ShmpStoreWriteInput | Record<string, unknown>) => {
  if (storeBodyHasFiles(body)) {
    return shmpRequest<ShmpStore>("/stores", {
      method: "POST",
      body: appendStoreFormData(body),
    });
  }
  return shmpRequest<ShmpStore>("/stores", {
    method: "POST",
    body: JSON.stringify(body),
  });
};

export const shmpUpdateStore = (
  id: string,
  body: ShmpStoreWriteInput | Record<string, unknown>,
) => {
  if (storeBodyHasFiles(body)) {
    return shmpRequest<ShmpStore>(`/stores/${id}`, {
      method: "PUT",
      body: appendStoreFormData(body),
    });
  }
  return shmpRequest<ShmpStore>(`/stores/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
};
export const shmpSetStoreBlocked = (id: string, orderBlocked: boolean) =>
  shmpRequest<{ orderBlocked: boolean }>(`/stores/${id}/block`, {
    method: "POST",
    body: JSON.stringify({ orderBlocked }),
  });

export const shmpDeleteStore = (id: string) =>
  shmpRequest<{ ok: boolean; _id: string }>(`/stores/${id}`, {
    method: "DELETE",
  });

export type ShmpStoreProfile = {
  store?: string | { _id?: string; storeName?: string; uid?: string; city?: string };
  storePrice?: number;
  storeItemCode?: string;
  storeImagePath?: string;
  isDisplayed?: boolean;
};

export const SHMP_OWN_SOURCE = "shmp-production";
export const SHMP_MY_PRODUCTS_SOURCE = "shmp-my-products";
const SHMP_OWN_IDS_KEY = "shmp_own_inventory_ids";

export type ShmpInventoryProduct = {
  _id: string;
  itemRef?: string;
  baseItemCode?: string;
  itemCode?: string;
  itemName?: string;
  barCode?: string;
  barcode?: string;
  unit?: string;
  unitRatioKind?: string;
  unitRatioValue?: number;
  cartonRatioKind?: string;
  cartonRatioValue?: number;
  packingLabels?: number;
  packingInners?: number;
  packingOuters?: number;
  packStockMaster?:
    | string
    | { _id?: string; itemName?: string; itemRef?: string };
  ratio?: number;
  sellingPrice?: number;
  sellingPriceUnit?: string;
  isDisplay?: boolean;
  description?: string;
  notes?: string;
  dimensions?: string;
  weight?: number;
  cartonWeight?: number;
  cartonDimensions?: string;
  pieceWeight?: number;
  pieceDimensions?: string;
  cbm?: number;
  shmpCategoryId?: string;
  shmpMasterCategory?: string;
  shmpSubCategory?: string;
  catalogBrand?: string;
  masterCategoryId?: string;
  category?: string | { _id?: string; subCategory?: string };
  company?: string | { _id?: string; name?: string; prefix?: string };
  imagePath?: string | string[];
  imageCount?: number;
  artwork?: ProductArtworkFile[];
  inQty?: { amountInCartons?: number; amountInUnits?: number };
  storeProfileList?: ShmpStoreProfile[];
  source?: string;
  ownInventory?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export function loadOwnShmpInventoryIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(SHMP_OWN_IDS_KEY) || "[]");
    return new Set(
      Array.isArray(raw) ? raw.map((id) => String(id || "")).filter(Boolean) : [],
    );
  } catch {
    return new Set();
  }
}

export function rememberOwnShmpInventoryId(id: string) {
  const trimmed = String(id || "").trim();
  if (!trimmed || typeof window === "undefined") return;
  const ids = loadOwnShmpInventoryIds();
  ids.add(trimmed);
  localStorage.setItem(SHMP_OWN_IDS_KEY, JSON.stringify([...ids]));
}

/** Existing STL/SHMP selling catalogue is not production inventory. */
export function isFreshShmpInventory(
  product: {
    _id?: string;
    productId?: string;
    source?: unknown;
    ownInventory?: unknown;
  },
  ownIds: Set<string> = loadOwnShmpInventoryIds(),
) {
  const id = String(product._id || product.productId || "");
  if (id && ownIds.has(id)) return true;
  if (product.ownInventory === true) return true;
  return String(product.source ?? "") === SHMP_OWN_SOURCE;
}

function normalizeCompanyKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** STL selling-company labels. SHMP production keeps its own catalogue. */
export function isStlCompanyLabel(
  company?: string | { name?: string; prefix?: string } | null,
) {
  if (!company || typeof company === "string") return false;
  const hay = normalizeCompanyKey(
    `${company.name ?? ""} ${company.prefix ?? ""}`,
  );
  if (!hay) return false;
  return hay === "stl" || (hay.includes("stl") && !hay.includes("shmp"));
}

export function baseItemCodeOf(product: {
  baseItemCode?: unknown;
  itemCode?: unknown;
}): string {
  return String(product.baseItemCode ?? product.itemCode ?? "").trim();
}

export type ShmpStoreProfileInput = {
  storeId: string;
  storePrice?: number;
  storeItemCode?: string;
  isDisplayed?: boolean;
};

export type ShmpCategory = {
  _id: string;
  masterCategoryName: string;
  subCategory: string;
};

export const shmpCategories = () => shmpRequest<ShmpCategory[]>("/categories");

export const shmpCreateCategory = (body: {
  masterCategoryName: string;
  subCategory?: string;
}) =>
  shmpRequest<ShmpCategory>("/categories", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpDeleteCategory = (id: string) =>
  shmpRequest<{ ok: boolean; _id: string }>(`/categories/${id}`, {
    method: "DELETE",
  });

export const shmpInventory = (
  params?: Record<string, string>,
  signal?: AbortSignal,
) => {
  const q = new URLSearchParams(params || {});
  const qs = q.toString();
  return shmpRequest<ShmpInventoryProduct[]>(
    `/inventory${qs ? `?${qs}` : ""}`,
    signal ? { signal } : {},
  );
};

export const shmpInventoryProduct = (id: string) =>
  shmpRequest<ShmpInventoryProduct>(`/inventory/${id}`);

export const shmpCreateInventory = (body: Record<string, unknown>) =>
  shmpRequest<ShmpInventoryProduct>("/inventory", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpUpdateInventory = (
  id: string,
  body: Record<string, unknown>,
  options?: { module?: "inventory" | "catalog" },
) =>
  shmpRequest<ShmpInventoryProduct>(
    `/inventory/${id}${options?.module ? `?module=${options.module}` : ""}`,
    {
      method: "PUT",
      body: JSON.stringify(body),
    },
  );

export const shmpDeleteInventory = (id: string) =>
  shmpRequest<{ ok: boolean; _id: string }>(`/inventory/${id}`, {
    method: "DELETE",
  });

export const shmpMyProducts = (
  params?: Record<string, string>,
  signal?: AbortSignal,
) => {
  const q = new URLSearchParams(params || {});
  const qs = q.toString();
  return shmpRequest<ShmpInventoryProduct[]>(
    `/my-products${qs ? `?${qs}` : ""}`,
    signal ? { signal } : {},
  );
};

export const shmpMyProduct = (id: string) =>
  shmpRequest<ShmpInventoryProduct>(`/my-products/${id}`);

export const shmpCreateMyProduct = (body: Record<string, unknown>) =>
  shmpRequest<ShmpInventoryProduct>("/my-products", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const shmpUpdateMyProduct = (id: string, body: Record<string, unknown>) =>
  shmpRequest<ShmpInventoryProduct>(`/my-products/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const shmpDeleteMyProduct = (id: string) =>
  shmpRequest<{ ok: boolean; _id: string }>(`/my-products/${id}`, {
    method: "DELETE",
  });

export const shmpUpsertStoreProfile = (
  productId: string,
  body: {
    storeId: string;
    storePrice?: number;
    storeItemCode?: string;
    isDisplayed?: boolean;
  },
) =>
  shmpRequest<ShmpInventoryProduct>(`/inventory/${productId}/store-profile`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

export const shmpRemoveStoreProfile = (productId: string, storeId: string) =>
  shmpRequest<{ ok: boolean }>(
    `/inventory/${productId}/store-profile/${storeId}`,
    { method: "DELETE" },
  );
