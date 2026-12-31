import type {
  PendingOrder,
  WarehouseCheckLine,
  WarehouseCheckOrder,
  WarehouseCheckStep,
} from "./types";

export const CHECK_LABELS: Record<WarehouseCheckStep, string> = {
  1: "First Check",
  2: "Double Check",
  3: "Loading Check",
};

export function parseCheckStep(value: string | null): WarehouseCheckStep {
  if (value === "2") return 2;
  if (value === "3") return 3;
  return 1;
}

/** Open the check that matches the order status shown on the list. */
export function warehouseOpenStep(order: {
  firstCheck?: boolean;
  doubleCheck?: boolean;
  loadCheck?: boolean;
}): WarehouseCheckStep {
  if (order.loadCheck) return 3;
  // First check is finished, so the order is in double check until it is loaded.
  if (order.doubleCheck || order.firstCheck) return 2;
  return 1;
}

export function warehouseBasePath(pathname: string) {
  return pathname.startsWith("/admin") ? "/admin/warehouse" : "/warehouse";
}

/** Delivered-tab detail link. Other tabs keep the check flow under /[id]. */
export function warehouseDeliveredDetailHref(base: string, orderId: string) {
  const id = String(orderId || "").trim();
  if (!id) return "";
  const root = String(base || "").replace(/\/$/, "") || "/warehouse";
  return `${root}/delivered/${encodeURIComponent(id)}`;
}

/** Back link from a delivered detail page to the Delivered list tab. */
export function warehouseDeliveredListHref(base: string) {
  const root = String(base || "").replace(/\/$/, "") || "/warehouse";
  return `${root}?tab=2`;
}

/** Parse `?tab=` for warehouse list tabs (0 pending, 1 upcoming, 2 delivered, 4 loaded). */
export function parseWarehouseListTab(
  value: string | null | undefined,
): 0 | 1 | 2 | 4 {
  if (value === "1") return 1;
  if (value === "2") return 2;
  if (value === "4") return 4;
  return 0;
}

/**
 * Confirmed-order payload from GET /warehouse/product/confirmed.
 * Accepts `{ order }` or a bare order document.
 */
export function asDeliveredWarehouseOrder(
  data: unknown,
): WarehouseCheckOrder | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  const nested = o.order;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    const order = nested as WarehouseCheckOrder;
    if (typeof order._id === "string" && order._id) return order;
    return null;
  }
  if (typeof o._id === "string" && o._id) return data as WarehouseCheckOrder;
  return null;
}

export function warehouseLineProductId(line: WarehouseCheckLine) {
  if (typeof line.product === "string") return line.product;
  return line.product?._id || "";
}

export function cartonLabel(line: WarehouseCheckLine) {
  const ids = Array.isArray(line.cartonId) ? line.cartonId.filter((n) => n != null) : [];
  if (ids.length >= 2) return `Carton #${ids[0]} - ${ids[1]}`;
  if (ids.length === 1) return `Carton #${ids[0]}`;
  return "";
}

export function checkFlagForStep(step: WarehouseCheckStep): "firstCheck" | "doubleCheck" | "loadCheck" {
  if (step === 2) return "doubleCheck";
  if (step === 3) return "loadCheck";
  return "firstCheck";
}

export function warehouseLineName(line: WarehouseCheckLine) {
  if (line.product && typeof line.product === "object") {
    return line.product.itemName || line.product.itemRef || line.itemName || line.itemRef || "Product";
  }
  return line.itemName || line.itemRef || "Product";
}

export function warehouseLineRef(line: WarehouseCheckLine) {
  if (line.product && typeof line.product === "object") {
    return line.product.itemRef || line.itemRef || "";
  }
  return line.itemRef || "";
}

export function warehouseLineUnit(line: WarehouseCheckLine) {
  if (line.product && typeof line.product === "object") {
    return line.product.unit || line.unit || "PCS";
  }
  return line.unit || line.unitAv || line.unitReq || "PCS";
}

export function warehouseLineRatio(line: WarehouseCheckLine) {
  if (line.product && typeof line.product === "object") {
    return Number(line.product.ratio) || Number(line.ratio) || 0;
  }
  return Number(line.ratio) || 0;
}

function warehouseLineStockPieces(line: WarehouseCheckLine) {
  if (!line.product || typeof line.product !== "object") return null;
  const ratio = warehouseLineRatio(line) || 1;
  const cartons = Number(line.product.inQty?.amountInCartons) || 0;
  const units = Number(line.product.inQty?.amountInUnits) || 0;
  return cartons * ratio + units;
}

function warehouseLineDeductPieces(line: WarehouseCheckLine) {
  const qty = Number(line.quantityAv) || 0;
  if (qty === 0) return 0;
  const unit = String(line.unitAv || line.unitReq || "").toUpperCase();
  if (unit === "CARTONS") return qty * (warehouseLineRatio(line) || 1);
  return qty;
}

export type InvoiceStockShortage = {
  name: string;
  need: number;
  have: number;
};

/** Lines whose available quantity is more than current stock. */
export function invoiceStockShortages(
  lines: WarehouseCheckLine[],
): InvoiceStockShortage[] {
  const shortages: InvoiceStockShortage[] = [];
  for (const line of lines) {
    const have = warehouseLineStockPieces(line);
    if (have == null) continue;
    const need = warehouseLineDeductPieces(line);
    if (need <= 0 || have >= need) continue;
    shortages.push({
      name: warehouseLineName(line),
      need,
      have,
    });
  }
  return shortages;
}

export function invoiceLowStockWarning(shortages: InvoiceStockShortage[]) {
  if (!shortages.length) return "";
  const rows = shortages
    .map((row) => `${row.name}: need ${row.need}, stock ${row.have}`)
    .join("\n");
  return (
    "Stock is low for:\n" +
    rows +
    "\n\nAfter this invoice, stock will go negative. Generate the invoice anyway?"
  );
}

export function lineIsChecked(line: WarehouseCheckLine, step: WarehouseCheckStep) {
  if (step === 2) return Boolean(line.doubleCheck);
  if (step === 3) return Boolean(line.loadCheck);
  return Boolean(line.firstCheck);
}

/** Zero-quantity lines on double check count as checked. Other lines need the checkbox. */
export function lineReadyToConfirm(line: WarehouseCheckLine, step: WarehouseCheckStep) {
  if (step === 2 && Number(line.quantityAv) === 0) return true;
  return lineIsChecked(line, step);
}

export function sortZeroQuantityFirst(lines: WarehouseCheckLine[]) {
  return [...lines].sort((a, b) => {
    const aZero = Number(a.quantityAv) === 0 ? 0 : 1;
    const bZero = Number(b.quantityAv) === 0 ? 0 : 1;
    return aZero - bZero;
  });
}

export type WarehouseListStatus = "pending" | "first" | "double" | "unloaded";

function isUnloadedFlag(unloaded: unknown) {
  return unloaded === true || unloaded === 1 || unloaded === "true";
}

/** Pending-list bucket. Loaded orders (load check, not marked unloaded) are omitted. */
export function warehouseListStatus(order: {
  unloaded?: unknown;
  loadCheck?: boolean;
  doubleCheck?: boolean;
  firstCheck?: boolean;
}): WarehouseListStatus | "loaded" {
  if (isUnloadedFlag(order.unloaded)) return "unloaded";
  if (order.loadCheck) return "loaded";
  if (order.doubleCheck) return "double";
  if (order.firstCheck) return "first";
  return "pending";
}

export function pendingCheckRank(order: {
  unloaded?: unknown;
  doubleCheck?: boolean;
  firstCheck?: boolean;
  loadCheck?: boolean;
}) {
  if (isUnloadedFlag(order.unloaded)) return 3;
  if (order.loadCheck) return 4;
  if (order.doubleCheck) return 2;
  if (order.firstCheck) return 1;
  return 0;
}

/** Pull the order list out of warehouse API payloads (`orderArr`, raw arrays, etc.). */
export function ordersFromWarehousePayload(data: unknown): PendingOrder[] {
  if (Array.isArray(data)) return data as PendingOrder[];
  if (!data || typeof data !== "object") return [];
  const o = data as Record<string, unknown>;
  for (const key of [
    "orderArr",
    "orders",
    "data",
    "tempOder",
    "tempOrder",
    "order",
    "results",
  ]) {
    if (Array.isArray(o[key])) return o[key] as PendingOrder[];
  }
  return [];
}

/** Pending page order: pending, then first check, then double check, then unloaded. */
export function sortPendingWarehouseOrders<
  T extends {
    unloaded?: boolean;
    loadCheck?: boolean;
    doubleCheck?: boolean;
    firstCheck?: boolean;
  },
>(orders: T[]) {
  return orders
    .filter((order) => warehouseListStatus(order) !== "loaded")
    .sort((a, b) => pendingCheckRank(a) - pendingCheckRank(b));
}

const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;

let sundayDeliveryEnabled = false;

/** Remember the Super Admin Sunday delivery setting for warehouse date windows. */
export function setSundayDeliveryEnabled(enabled: boolean) {
  sundayDeliveryEnabled = enabled;
}

export function isSundayDeliveryEnabled() {
  return sundayDeliveryEnabled;
}

function dubaiWeekday(instant: Date) {
  return new Date(instant.getTime() + DUBAI_OFFSET_MS).getUTCDay();
}

/** Start of the current Dubai calendar day. */
export function dubaiDayStart(now = Date.now()) {
  const dubaiNow = new Date(now + DUBAI_OFFSET_MS);
  return new Date(
    Date.UTC(
      dubaiNow.getUTCFullYear(),
      dubaiNow.getUTCMonth(),
      dubaiNow.getUTCDate(),
      0,
      0,
      0,
      0,
    ) - DUBAI_OFFSET_MS,
  );
}

/**
 * Warehouse work day is the coming Dubai calendar day.
 * With Sunday delivery off, a Sunday is skipped and Monday is the work day.
 */
export function warehouseWorkDayRange(
  now = Date.now(),
  sundayDelivery = sundayDeliveryEnabled,
) {
  const dubaiNow = new Date(now + DUBAI_OFFSET_MS);
  const y = dubaiNow.getUTCFullYear();
  const m = dubaiNow.getUTCMonth();
  let d = dubaiNow.getUTCDate() + 1;
  if (!sundayDelivery) {
    const next = new Date(Date.UTC(y, m, d));
    if (next.getUTCDay() === 0) d += 1;
  }
  return {
    start: new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - DUBAI_OFFSET_MS),
    end: new Date(Date.UTC(y, m, d, 23, 59, 59, 999) - DUBAI_OFFSET_MS),
  };
}

/** Saturday pending moves to Monday while Sunday delivery is off. */
export function pendingSkipsSunday(
  now = Date.now(),
  sundayDelivery = sundayDeliveryEnabled,
) {
  if (sundayDelivery) return false;
  const nextCalendarDay = warehouseWorkDayRange(now, true);
  return dubaiWeekday(nextCalendarDay.start) === 0;
}

/**
 * Dates that belong on Pending.
 * On Saturday with Sunday delivery off, the work day is Monday, but orders
 * already placed for Sunday stay on Pending. Leaving them out drops them
 * from Pending, Upcoming, and overdue.
 */
export function warehousePendingRange(
  now = Date.now(),
  sundayDelivery = sundayDeliveryEnabled,
) {
  const work = warehouseWorkDayRange(now, sundayDelivery);
  if (!pendingSkipsSunday(now, sundayDelivery)) return work;
  const skippedSunday = warehouseWorkDayRange(now, true);
  return { start: skippedSunday.start, end: work.end };
}

/** A YYYY-MM-DD value that falls on Sunday. */
export function isSundayDateInput(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0;
}

/** Next calendar day as YYYY-MM-DD (UTC date parts). */
export function nextCalendarDateInput(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value;
  const next = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1),
  );
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * When Sunday delivery is off, Sunday inputs become Monday.
 * Callers should toast when shiftedFromSunday is true.
 */
export function normalizeDeliveryDateInput(
  value: string,
  sundayEnabled = sundayDeliveryEnabled,
) {
  const date = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { date, shiftedFromSunday: false };
  }
  if (!sundayEnabled && isSundayDateInput(date)) {
    return {
      date: nextCalendarDateInput(date),
      shiftedFromSunday: true,
    };
  }
  return { date, shiftedFromSunday: false };
}

export const SUNDAY_DELIVERY_OFF_MESSAGE =
  "Orders cannot be placed for Sunday. Delivery date moved to Monday.";

export function invoiceLabel(order: PendingOrder | WarehouseCheckOrder) {
  if (order.tempOrderInvoiceNo) return String(order.tempOrderInvoiceNo);
  if ("invoiceNumber" in order && order.invoiceNumber) {
    return String(order.invoiceNumber);
  }
  return "";
}

export function storeId(order: PendingOrder | WarehouseCheckOrder) {
  if (order.store && typeof order.store === "object" && order.store._id) {
    return String(order.store._id);
  }
  if (typeof order.store === "string") return order.store;
  return "";
}

export function storeTitle(order: PendingOrder | WarehouseCheckOrder) {
  if (order.store && typeof order.store === "object") {
    return order.store.storeName || order.store.name || "";
  }
  if ("storeName" in order && order.storeName) return String(order.storeName);
  if (typeof order.store === "string" && order.store) return order.store;
  return "Store";
}

export function storeMarks(order: PendingOrder | WarehouseCheckOrder) {
  if (order.store && typeof order.store === "object" && order.store.marks) {
    return String(order.store.marks).trim();
  }
  return "";
}

export function storeDescription(order: PendingOrder) {
  const store = typeof order.store === "object" ? order.store : undefined;
  const city = store?.city || order.city;
  const country = store?.country || order.country;
  if ((order.isTempStore || !store) && city && country) {
    return `${city}, ${country}`;
  }
  return store?.alias || "";
}

export function assigneeLabel(order: PendingOrder | WarehouseCheckOrder) {
  const assignee = order.assignee;
  if (typeof assignee === "object" && assignee && "name" in assignee) {
    return assignee.name || "N/A";
  }
  if (typeof assignee === "string" && assignee.trim()) return assignee;
  return "N/A";
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

/** Calendar day for display: `dd-mm-yyyy`. A date-only value stays on that day. */
export function formatDisplayDate(value?: string | null) {
  if (value == null) return "";
  const text = String(value).trim();
  if (!text || text === "null") return "";
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!iso) return "";
  const hasClock = text.includes("T") || text.includes(":");
  if (!hasClock) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  const dubai = new Date(parsed.getTime() + DUBAI_OFFSET_MS);
  return `${pad2(dubai.getUTCDate())}-${pad2(dubai.getUTCMonth() + 1)}-${dubai.getUTCFullYear()}`;
}

/**
 * Date and time an order was placed, in Dubai (UTC+4, no DST).
 *
 * Example: `01-12-2026 · 18:30`. A date with no clock stays on that calendar
 * day and does not invent a time.
 */
export function formatOrderPlacedLabel(value?: string | null) {
  if (value == null) return "";
  const text = String(value).trim();
  if (!text || text === "null") return "";
  const day = formatDisplayDate(text);
  if (!day) return "";
  const hasClock = text.includes("T") || text.includes(":");
  if (!hasClock) return day;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return day;
  const dubai = new Date(parsed.getTime() + DUBAI_OFFSET_MS);
  return `${day} · ${pad2(dubai.getUTCHours())}:${pad2(dubai.getUTCMinutes())}`;
}

export function formatOrderDate(value?: string) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value).slice(0, 10);
  }
  return parsed.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function orderDateInputValue(value?: string) {
  if (!value) return "";
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return text.slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}
