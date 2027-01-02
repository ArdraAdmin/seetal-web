export type ShmpOrderCardProduct = {
  itemRef?: string;
  itemName?: string;
  cartonRatioKind?: string;
  cartonRatioValue?: number | null;
  ratio?: number | null;
  notes?: string;
};

function text(value: unknown) {
  return String(value ?? "").trim();
}

function finiteNumber(value: unknown) {
  if (value === undefined || value === null || value === "") return null;
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

function formatRatioQty(value: number) {
  if (Math.abs(value - Math.round(value)) < 0.0001) return String(Math.round(value));
  return String(Math.round(value * 100) / 100);
}

/** Carton ratio label for an orders-board product row. */
export function orderCardCartonRatioLabel(product: ShmpOrderCardProduct) {
  const kind = text(product.cartonRatioKind);
  const carton = finiteNumber(product.cartonRatioValue);
  if (carton != null && carton > 0) {
    return kind ? `${formatRatioQty(carton)} ${kind}` : `${formatRatioQty(carton)} / CTN`;
  }
  const ratio = finiteNumber(product.ratio);
  if (ratio != null && ratio > 0) return `${formatRatioQty(ratio)} / CTN`;
  return "";
}

export function orderCardProductTitle(product: ShmpOrderCardProduct) {
  return text(product.itemRef) || text(product.itemName) || "Item";
}

export function slimOrderCardProducts(value: unknown): ShmpOrderCardProduct[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const product =
      row && typeof row === "object" ? (row as ShmpOrderCardProduct) : {};
    return {
      itemRef: text(product.itemRef) || undefined,
      itemName: text(product.itemName) || undefined,
      cartonRatioKind: text(product.cartonRatioKind) || undefined,
      cartonRatioValue: finiteNumber(product.cartonRatioValue),
      ratio: finiteNumber(product.ratio),
      notes: text(product.notes) || undefined,
    };
  });
}

/** Card rows from a list payload, using attached cardProducts or populated lines. */
export function orderCardProductsFromOrder(order: unknown): ShmpOrderCardProduct[] {
  if (!order || typeof order !== "object") return [];
  const row = order as {
    cardProducts?: unknown;
    productDetails?: Array<{
      itemRef?: unknown;
      itemName?: unknown;
      ratio?: unknown;
      cartonRatioValue?: unknown;
      product?: unknown;
    }>;
  };
  if (Array.isArray(row.cardProducts)) return slimOrderCardProducts(row.cardProducts);
  return (row.productDetails || []).map((line) => {
    const product =
      line.product && typeof line.product === "object"
        ? (line.product as ShmpOrderCardProduct & { notes?: unknown })
        : {};
    return {
      itemRef: text(product.itemRef || line.itemRef) || undefined,
      itemName: text(product.itemName || line.itemName) || undefined,
      cartonRatioKind: text(product.cartonRatioKind) || undefined,
      cartonRatioValue:
        finiteNumber(product.cartonRatioValue) ?? finiteNumber(line.cartonRatioValue),
      ratio: finiteNumber(product.ratio) ?? finiteNumber(line.ratio),
      notes: text(product.notes) || undefined,
    };
  });
}
