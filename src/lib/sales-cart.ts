import type { Product, SalesCartLine } from "./types";
import { dropSalesCatalogCache } from "./sales-company";
import { loadSelectedSalesCompany } from "./sales-selected-company";
import {
  productCategoryId,
  productMasterCategoryId,
} from "./product-category";
import {
  productRatio,
  productUnit,
  productUnitPrice,
} from "./sales";

const PREFIX = "stl_sales_cart_";
const CATALOG_KEY = "stl_sales_catalog";
const EVENT = "stl-sales-cart";

export function clearCatalogCache() {
  dropSalesCatalogCache();
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(CATALOG_KEY);
    localStorage.removeItem(CATALOG_KEY);
  } catch {
    /* storage may be unavailable */
  }
}

function key(storeId: string) {
  const company = loadSelectedSalesCompany()?.name || "none";
  return `${PREFIX}${company}_${storeId}`;
}

export function loadCart(storeId: string): SalesCartLine[] {
  if (typeof window === "undefined" || !storeId) return [];
  try {
    const raw = localStorage.getItem(key(storeId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SalesCartLine[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((line) => {
      const storeCost = Number(line.storeCost) || 0;
      const catalog =
        line.catalogStoreCost == null || Number.isNaN(Number(line.catalogStoreCost))
          ? storeCost
          : Number(line.catalogStoreCost);
      return { ...line, storeCost, catalogStoreCost: catalog };
    });
  } catch {
    return [];
  }
}

export function saveCart(storeId: string, lines: SalesCartLine[]) {
  if (typeof window === "undefined" || !storeId) return;
  const payload = JSON.stringify(lines);
  try {
    localStorage.setItem(key(storeId), payload);
  } catch {
    clearCatalogCache();
    localStorage.setItem(key(storeId), payload);
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { storeId } }));
}

export function clearCart(storeId: string) {
  saveCart(storeId, []);
}

export function cartCount(storeId: string) {
  return loadCart(storeId).reduce((sum, line) => sum + (Number(line.quantityReq) || 0), 0);
}

export function upsertCartLine(storeId: string, line: SalesCartLine) {
  const lines = loadCart(storeId).filter((item) => item.productId !== line.productId);
  if (line.quantityReq > 0) lines.push(line);
  saveCart(storeId, lines);
  return lines;
}

export function removeCartLine(storeId: string, productId: string) {
  const lines = loadCart(storeId).filter((item) => item.productId !== productId);
  saveCart(storeId, lines);
  return lines;
}

export function cartLineFromProduct(
  product: Product,
  quantity: number,
  unitReq: string,
): SalesCartLine | null {
  const productId = product._id;
  const categoryId = productCategoryId(product);
  const masterCategoryId = productMasterCategoryId(product);
  if (!productId || !categoryId) return null;
  const unitPrice = productUnitPrice(product);
  const cartonRatio = Number(product.cartonRatioValue);
  return {
    productId,
    itemName: product.itemName || product.itemRef || "Product",
    itemRef: product.itemRef || "",
    unit: productUnit(product),
    ratio: productRatio(product),
    cartonRatioValue:
      Number.isFinite(cartonRatio) && cartonRatio > 0 ? cartonRatio : undefined,
    storeCost: unitPrice,
    catalogStoreCost: unitPrice,
    quantityReq: quantity,
    unitReq,
    categoryId,
    masterCategoryId,
  };
}

export function onCartChange(storeId: string, callback: () => void) {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ storeId?: string }>).detail;
    if (!detail?.storeId || detail.storeId === storeId) callback();
  };
  window.addEventListener(EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
