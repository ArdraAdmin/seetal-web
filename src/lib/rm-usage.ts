export type RmUsageLine = {
  kind?: string;
  name?: string;
  code?: string;
  qtyPerCarton?: number;
  quantity?: number;
  balance?: number | null;
};

export function formatRmQty(value: number) {
  const amount = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-AE", {
    maximumFractionDigits: 2,
  }).format(amount);
}

export function packagingSummary(lines: RmUsageLine[]) {
  let cartons = 0;
  let labels = 0;
  for (const line of lines) {
    const quantity = Number(line.quantity) || 0;
    if (line.kind === "Carton") cartons += quantity;
    if (line.kind === "Label") labels += quantity;
  }
  return { cartons, labels };
}

export function usageShortage(line: RmUsageLine) {
  const need = Number(line.quantity) || 0;
  if (line.balance == null || !Number.isFinite(Number(line.balance))) return 0;
  return Math.max(0, need - Number(line.balance));
}

export function draftCartonTotal(rows: Array<{ cartonQty: string }>) {
  return rows.reduce((sum, row) => {
    const qty = Number(row.cartonQty);
    if (!Number.isFinite(qty) || qty <= 0) return sum;
    return sum + qty;
  }, 0);
}

export function formatRmDate(value?: string | null) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatRmDateTime(value?: string | null) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type NamedProduct = { itemName?: string; itemRef?: string } | string | null | undefined;
type NamedOrder = { tempOrderInvoiceNo?: string } | string | null | undefined;

export function usageProductLabel(product: NamedProduct) {
  if (!product || typeof product === "string") return "Inventory";
  return product.itemName || product.itemRef || "Inventory";
}

export function approvalProductLabel(product: NamedProduct) {
  if (!product) return "Product no longer in catalogue";
  if (typeof product === "string") return "Item";
  return product.itemName || product.itemRef || "Item";
}

export function usageOrderLabel(order: NamedOrder) {
  if (!order || typeof order === "string") return "";
  return order.tempOrderInvoiceNo || "";
}

export function usageQuantityLabel(entry: {
  labels?: number;
  cartons?: number;
  boxes?: number;
  packaging?: {
    name?: string;
    itemNumber?: string;
    quantity?: number;
  };
}) {
  if (entry.packaging) {
    const quantity = formatRmQty(Number(entry.packaging.quantity) || 0);
    const name = entry.packaging.name || "Packaging";
    const number = entry.packaging.itemNumber ? ` (${entry.packaging.itemNumber})` : "";
    return `${quantity} × ${name}${number}`;
  }
  const parts: string[] = [];
  const labels = Number(entry.labels) || 0;
  const cartons = Number(entry.cartons) || 0;
  const boxes = Number(entry.boxes) || 0;
  if (labels > 0) parts.push(`${formatRmQty(labels)} labels`);
  if (cartons > 0) parts.push(`${formatRmQty(cartons)} cartons`);
  if (boxes > 0) parts.push(`${formatRmQty(boxes)} boxes`);
  return parts.join(" · ");
}

function usageTime(row: { receiptDate?: string | null; createdAt?: string | null }) {
  const time = new Date(row.receiptDate || row.createdAt || "").getTime();
  return Number.isFinite(time) ? time : 0;
}

/** Newest use first, so the last inventory taken is at the top. */
export function usageLogOrder<T extends { receiptDate?: string | null; createdAt?: string | null }>(
  rows: T[],
) {
  return [...rows].sort((a, b) => usageTime(b) - usageTime(a));
}

export function usageLogMatches(
  entry: {
    product?: NamedProduct;
    order?: NamedOrder;
    remarks?: string;
    packaging?: { name?: string; itemNumber?: string };
  },
  query: string,
) {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  const product = entry.product && typeof entry.product === "object" ? entry.product : null;
  const haystack = [
    usageProductLabel(entry.product),
    product?.itemRef || "",
    usageOrderLabel(entry.order),
    entry.remarks || "",
    entry.packaging?.name || "",
    entry.packaging?.itemNumber || "",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(term);
}
