import type { Product, SalesCartLine, StoreProfile } from "./types";
import { salesCartonRatio } from "./shmp-inventory-packing";
import { personId, storeAssignedToSalesman as assignedToSalesman } from "./store-access";
export {
  isShmpManufacturingProduct,
  productCategoryId,
  productMasterCategoryId,
} from "./product-category";

export function salesMoney(value: number) {
  const amount = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat("en-AE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `AED ${formatted}`;
}

/** Short AED label for dashboard figures. Values under 10,000 stay exact. */
export function compactMoney(value: number) {
  const amount = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `AED ${sign}${(abs / 1_000_000_000).toFixed(1)}B`;
  }
  if (abs >= 1_000_000) {
    return `AED ${sign}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 10_000) {
    return `AED ${sign}${(abs / 1_000).toFixed(1)}K`;
  }
  return salesMoney(amount);
}

export function roundMoney(value: number) {
  return Number((Number(value) || 0).toFixed(2));
}

export function lineUnitPriceEdited(line: {
  storeCost?: number;
  catalogStoreCost?: number;
  priceChangeReq?: boolean;
}) {
  if (line.priceChangeReq === true) return true;
  const storeCost = Number(line.storeCost) || 0;
  const catalog = Number(line.catalogStoreCost);
  if (!Number.isFinite(catalog)) return false;
  return Math.abs(storeCost - catalog) > 0.009;
}

export function cartUnitPriceEdited(
  lines: { storeCost?: number; catalogStoreCost?: number; priceChangeReq?: boolean }[],
) {
  return lines.some(lineUnitPriceEdited);
}

export function productUnitPrice(product: Product) {
  const store = Number(product.currentStorePrice);
  if (Number.isFinite(store) && store > 0) return store;
  return Number(product.sellingPrice) || 0;
}

export function productUnit(product: Product) {
  return product.unit || "PCS";
}

export function productRatio(product: Product) {
  return Number(product.ratio) || 0;
}

/** Sets or boxes per carton, falling back to pieces per carton. */
export function productCartonRatio(product: {
  cartonRatioValue?: unknown;
  ratio?: unknown;
}) {
  return salesCartonRatio(product);
}

export function productCartonStock(product: Product) {
  const value = product.inQty?.amountInCartons ?? product.amountInCartons ?? 0;
  return Math.max(0, Number(value) || 0);
}

export function productUnitStock(product: Product) {
  const value = product.inQty?.amountInUnits ?? product.amountInUnits ?? 0;
  return Math.max(0, Number(value) || 0);
}

/** Copy the catalogue carton ratio onto cart lines that were saved with only pieces per carton. */
export function withPackingCartonRatio<T extends { itemRef?: string; cartonRatioValue?: number }>(
  lines: T[],
  packing: { itemRef?: string; cartonRatioValue?: number }[],
): T[] {
  const byRef = new Map<string, number>();
  for (const row of packing) {
    const ref = String(row.itemRef || "")
      .trim()
      .replace(/^'+/, "")
      .toLowerCase();
    const carton = Number(row.cartonRatioValue);
    if (!ref || !(carton > 0)) continue;
    byRef.set(ref, carton);
  }
  return lines.map((line) => {
    const ref = String(line.itemRef || "")
      .trim()
      .replace(/^'+/, "")
      .toLowerCase();
    const carton = byRef.get(ref);
    if (!carton || line.cartonRatioValue === carton) return line;
    return { ...line, cartonRatioValue: carton };
  });
}

/** Carton price multiplier from the product being ordered, keyed by product id. */
export function withProductCartonRatio<
  T extends { productId: string; cartonRatioValue?: number },
>(
  lines: T[],
  products: { _id?: string; cartonRatioValue?: unknown }[],
): T[] {
  const byId = new Map<string, number>();
  for (const product of products) {
    const id = String(product._id || "");
    const carton = Number(product.cartonRatioValue);
    if (!id || !Number.isFinite(carton) || !(carton > 0)) continue;
    byId.set(id, carton);
  }
  return lines.map((line) => {
    const carton = byId.get(line.productId);
    if (!carton || line.cartonRatioValue === carton) return line;
    return { ...line, cartonRatioValue: carton };
  });
}

export function lineAggregate(
  line: Pick<SalesCartLine, "storeCost" | "quantityReq" | "unitReq" | "ratio" | "cartonRatioValue">,
) {
  const qty = Number(line.quantityReq) || 0;
  const cost = Number(line.storeCost) || 0;
  const multiplier = salesCartonRatio(line);
  const amount =
    String(line.unitReq).toUpperCase() === "CARTONS" ? cost * qty * multiplier : cost * qty;
  return roundMoney(amount);
}

export function lineUnitQty(line: Pick<SalesCartLine, "quantityReq" | "unitReq" | "ratio">) {
  const qty = Number(line.quantityReq) || 0;
  if (String(line.unitReq).toUpperCase() === "CARTONS") {
    return qty * (Number(line.ratio) || 0);
  }
  return qty;
}

export function cartTotals(lines: SalesCartLine[]) {
  const totalCost = roundMoney(lines.reduce((sum, line) => sum + lineAggregate(line), 0));
  const totalQuantity = lines.reduce((sum, line) => sum + lineUnitQty(line), 0);
  return { totalCost, totalQuantity };
}

export function computedPayable(totalCost: number, discount: number, isVat = true) {
  let amount = totalCost - (totalCost / 100) * discount;
  if (isVat) amount += amount * 0.05;
  return roundMoney(amount);
}

export function todayDateInput() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function storeTitle(store: StoreProfile) {
  return store.storeName || store.name || "Store";
}

export function storeMarks(store: StoreProfile) {
  return String(store.marks || "").trim();
}

export function storeLocation(store: StoreProfile) {
  const city = String(store.city || "").trim();
  const country = String(store.country || "").trim();
  if (city && country) return `${city}, ${country}`;
  return city || country || String(store.alias || "").trim();
}

export function storeMatchesQuery(store: StoreProfile, query: string) {
  const tag = query.trim().toLowerCase();
  if (!tag) return true;
  const haystack = [
    store.storeName,
    store.name,
    store.alias,
    store.marks,
    store.city,
    store.country,
    store.addressLine1,
    store.uid,
  ]
    .map((value) => String(value || "").toLowerCase())
    .join(" ");
  return haystack.includes(tag);
}

export function productMatchesQuery(product: Product, query: string) {
  const tag = query.trim().toLowerCase();
  if (!tag) return true;
  const haystack = [
    product.itemName,
    product.itemRef,
    product.barCode,
    product.barcode,
  ]
    .map((value) => String(value || "").toLowerCase())
    .join(" ");
  return haystack.includes(tag);
}

export function storeSalesmanId(store: StoreProfile) {
  return personId(store.salesPerson ?? store.salesman);
}

export function storeAssignedToSalesman(store: StoreProfile, userId: string) {
  return assignedToSalesman(store, userId);
}

export function isTempStoreRecord(store: StoreProfile) {
  return Boolean(store.isTemp || store.isTempStore);
}

export function storeProductsHref(store: StoreProfile) {
  const title = storeTitle(store);
  const marks = storeMarks(store);
  const temp = isTempStoreRecord(store) ? "&temp=1" : "";
  return `/sales/stores/${store._id}?name=${encodeURIComponent(title)}&marks=${encodeURIComponent(marks)}${temp}`;
}

export function asStoreList(data: unknown): StoreProfile[] {
  if (Array.isArray(data)) return data as StoreProfile[];
  return [];
}

export function asProductList(data: unknown): Product[] {
  if (Array.isArray(data)) return data as Product[];
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    for (const key of ["products", "productArr", "product", "data", "items"]) {
      if (Array.isArray(o[key])) return o[key] as Product[];
    }
  }
  return [];
}

/** One page of the sales catalogue. An array is the legacy full dump. */
export function readSalesCatalogPage(data: unknown): {
  products: Product[];
  done: boolean;
} {
  if (Array.isArray(data)) {
    return { products: asProductList(data), done: true };
  }
  const products = asProductList(data);
  const hasMore = Boolean(
    data &&
      typeof data === "object" &&
      (data as { hasMore?: unknown }).hasMore,
  );
  return { products, done: !hasMore || products.length === 0 };
}
