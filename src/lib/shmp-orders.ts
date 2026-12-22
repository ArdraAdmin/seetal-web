export type ShmpOrderStore = {
  _id?: string;
  storeName?: string;
  uid?: string;
  city?: string;
};

/**
 * Carton counts are whole cartons. 110.91 counts as 110.
 * A value already within 0.0001 of an integer stays on that integer.
 */
export function wholeCartons(qty: number | null | undefined) {
  const n = Number(qty) || 0;
  if (!Number.isFinite(n) || n <= 0) return 0;
  const nearest = Math.round(n);
  if (Math.abs(n - nearest) < 0.0001) return nearest;
  return Math.floor(n);
}

function isPcsUnit(unit?: string | null) {
  const raw = String(unit || "").trim().toUpperCase();
  return raw === "PCS" || raw === "PC" || raw === "PIECE" || raw === "PIECES";
}

/** Line qty → whole cartons when unitReq is PCS. */
function qtyInCartons(
  qty: number | null | undefined,
  unit?: string | null,
  ratio?: number | null,
) {
  const n = Number(qty) || 0;
  if (!isPcsUnit(unit)) return wholeCartons(n);
  const r = Number(ratio) || 0;
  if (!(r > 0)) return wholeCartons(n);
  return wholeCartons(n / r);
}

function formatCartonQty(qty: number) {
  return String(wholeCartons(qty));
}

/** Colored pill classes for SHMP order lifecycle status text. */
export function orderStatusClass(status?: string | null) {
  const value = String(status || "").trim().toLowerCase();
  if (value === "delivered") {
    return "bg-emerald-100 text-emerald-800";
  }
  if (value === "confirmed") {
    return "bg-sky-100 text-sky-800";
  }
  if (
    value === "ready" ||
    value === "ready to deliver" ||
    value === "ready-to-deliver"
  ) {
    return "bg-violet-100 text-violet-800";
  }
  if (value === "inproduction" || value === "in production") {
    return "bg-indigo-100 text-indigo-800";
  }
  if (value === "cancelled" || value === "canceled") {
    return "bg-rose-100 text-rose-800";
  }
  if (value === "pending" || !value) {
    return "bg-amber-100 text-amber-900";
  }
  return "bg-slate-100 text-slate-700";
}

export function isOrderCancelled(status?: string | null) {
  return String(status || "").trim().toLowerCase() === "cancelled";
}

/** Pending-status orders first. Other orders keep the order they arrived in. */
export function sortOrdersPendingFirst<T extends { status?: string | null }>(
  orders: T[],
): T[] {
  return orders
    .map((order, index) => ({ order, index }))
    .sort((a, b) => {
      const rank = orderStatusRank(a.order.status) - orderStatusRank(b.order.status);
      if (rank !== 0) return rank;
      return a.index - b.index;
    })
    .map((row) => row.order);
}

function orderStatusRank(status?: string | null) {
  const value = String(status || "").trim().toLowerCase();
  if (!value || value === "pending") return 0;
  return 1;
}

export function orderStoreName(store: unknown) {
  if (!store) return "";
  if (typeof store === "string") return "";
  if (typeof store === "object" && "storeName" in store) {
    return String((store as ShmpOrderStore).storeName || "").trim();
  }
  return "";
}

export function orderStoreUid(store: unknown) {
  if (!store || typeof store !== "object" || !("uid" in store)) return "";
  return String((store as ShmpOrderStore).uid || "").trim();
}

export type OrderSection = "pending" | "ready" | "delivered" | "cancelled";

export type ShmpOrderDispatch = {
  ordered?: number;
  produced?: number;
  delivered?: number;
  ready?: number;
  section?: OrderSection;
};

export function orderSectionFromQty(input: {
  ordered?: number;
  delivered?: number;
  ready?: number;
}): OrderSection {
  const ordered = Number(input.ordered) || 0;
  const delivered = Number(input.delivered) || 0;
  const ready = Number(input.ready) || 0;
  if (ordered > 0 && delivered >= ordered - 0.0001) return "delivered";
  if (ready > 0.0001) return "ready";
  return "pending";
}

/** True when the list API already attached a carton board section to every row. */
export function ordersIncludeBoardDispatch(
  orders: Array<{ dispatch?: { section?: string } | null }>,
): boolean {
  return orders.every((order) => {
    const section = order.dispatch?.section;
    return (
      section === "pending" ||
      section === "ready" ||
      section === "delivered" ||
      section === "cancelled"
    );
  });
}

export function orderSection(order: {
  status?: string;
  dispatch?: ShmpOrderDispatch | null;
}): OrderSection {
  if (isOrderCancelled(order.status)) return "cancelled";
  const declared = order.dispatch?.section;
  if (
    declared === "pending" ||
    declared === "ready" ||
    declared === "delivered"
  ) {
    return declared;
  }
  if (order.dispatch) return orderSectionFromQty(order.dispatch);
  if (String(order.status || "") === "Delivered") return "delivered";
  return "pending";
}

export function dispatchFromLines(
  lines: Array<{
    ordered?: number;
    produced?: number;
    delivered?: number;
    ready?: number | null;
    unitReq?: string | null;
    ratio?: number | null;
  }>,
): ShmpOrderDispatch {
  let ordered = 0;
  let produced = 0;
  let delivered = 0;
  let ready = 0;
  for (const line of lines) {
    const unit = line.unitReq;
    const ratio = line.ratio;
    const orderedQty = qtyInCartons(line.ordered, unit, ratio);
    const producedQty = qtyInCartons(line.produced, unit, ratio);
    const deliveredQty = qtyInCartons(line.delivered, unit, ratio);
    const readyQty =
      line.ready == null
        ? Math.max(0, producedQty - deliveredQty)
        : qtyInCartons(line.ready, unit, ratio);
    ordered += orderedQty;
    produced += producedQty;
    delivered += deliveredQty;
    ready += readyQty;
  }
  return {
    ordered,
    produced,
    delivered,
    ready,
    section: orderSectionFromQty({ ordered, delivered, ready }),
  };
}

export function cartonProgressLabel(dispatch?: ShmpOrderDispatch | null) {
  const ordered = formatCartonQty(Number(dispatch?.ordered) || 0);
  const produced = formatCartonQty(Number(dispatch?.produced) || 0);
  const ready = formatCartonQty(Number(dispatch?.ready) || 0);
  const delivered = formatCartonQty(Number(dispatch?.delivered) || 0);
  return `${produced} cartons packed · ${ready} cartons ready · ${delivered} cartons delivered of ${ordered}`;
}

export type ReadyDeliveryLine = {
  productId: string;
  qty: number;
  name: string;
};

export function readyDeliveryLines(
  lines: Array<{
    product?: { _id?: string; itemName?: string } | string | null;
    ready?: number;
  }>,
): ReadyDeliveryLine[] {
  const result: ReadyDeliveryLine[] = [];
  for (const line of lines) {
    const product = line.product;
    const productId =
      product && typeof product === "object"
        ? String(product._id || "")
        : typeof product === "string"
          ? product
          : "";
    const qty = Number(line.ready) || 0;
    if (!productId || qty <= 0) continue;
    const name =
      product && typeof product === "object" && product.itemName
        ? product.itemName
        : "Item";
    result.push({ productId, qty, name });
  }
  return result;
}

export function companyIdOf(value: unknown) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && "_id" in value) {
    return String((value as { _id?: string })._id || "");
  }
  return "";
}

/** Payable amount when set; otherwise subtotal. */
export function orderPayableAmount(order: {
  payableAmount?: number | null;
  totalCost?: number | null;
}) {
  const raw = order.payableAmount ?? order.totalCost ?? 0;
  const amount = Number(raw);
  return Number.isFinite(amount) ? amount : 0;
}

/** Manufacturing board: invoice path must start with SHMP/ (or the older shmp/). */
export function isShmpOrderPath(invoiceNo: unknown) {
  return /^shmp\//i.test(String(invoiceNo || "").trim());
}

/**
 * These two Lav Sales jobs were numbered on the Sarvah path, then packed on
 * SHMP. Keep the stored invoice numbers and still list them on the board.
 */
const RESTORED_SHMP_BOARD_INVOICES = new Set([
  "sarvah/lav sales/0002",
  "sarvah/lav sales/0003",
]);

/** SHMP Orders and Production lists: SHMP paths, plus the two restored invoices. */
export function isShmpBoardInvoice(invoiceNo: unknown) {
  const value = String(invoiceNo || "").trim();
  if (isShmpOrderPath(value)) return true;
  return RESTORED_SHMP_BOARD_INVOICES.has(value.toLowerCase());
}

export function orderMatchesQuery(
  order: {
    _id?: string;
    tempOrderInvoiceNo?: string;
    status?: string;
    store?: unknown;
  },
  query: string,
) {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  const haystack = [
    order.tempOrderInvoiceNo,
    order._id,
    order.status,
    orderStoreName(order.store),
    orderStoreUid(order.store),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(term);
}
