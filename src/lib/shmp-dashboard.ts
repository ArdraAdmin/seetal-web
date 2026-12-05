export type HrDayFilter = "total" | "present" | "absent" | "leave" | "late";

export function parseHrDayFilter(
  value: string | null | undefined,
): HrDayFilter | null {
  if (
    value === "total" ||
    value === "present" ||
    value === "absent" ||
    value === "leave" ||
    value === "late"
  ) {
    return value;
  }
  return null;
}

export function attendanceFilterHref(filter: HrDayFilter): string {
  return `/shmp/attendance?filter=${filter}`;
}

export function hrFilterHref(filter: HrDayFilter): string {
  return attendanceFilterHref(filter);
}

export type SalesCategorySlice = {
  key: string;
  label: string;
  value: number;
  products: InventoryCategoryLine[];
};

export type InventoryCategoryLine = {
  id: string;
  name: string;
  itemCode: string;
  cartons: number;
  units: number;
  value: number;
};

export type CategoryNameLookup = {
  byId?: Readonly<Record<string, string>>;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isDatabaseId(value: string): boolean {
  return /^[a-f0-9]{24}$/i.test(value);
}

/** Category display name. A stored id is not a name. */
function categoryName(value: string): string {
  const name = value.split(" — ")[0].trim();
  if (!name || isDatabaseId(name)) return "";
  return name;
}

export type InventoryCategoryProduct = {
  _id?: unknown;
  productId?: unknown;
  itemName?: unknown;
  itemRef?: unknown;
  itemCode?: unknown;
  category?: unknown;
  categoryName?: unknown;
  masterCategoryName?: unknown;
  masterCategoryId?: unknown;
  shmpMasterCategory?: unknown;
  shmpSubCategory?: unknown;
  shmpCategoryId?: unknown;
};

function lookupName(
  lookup: CategoryNameLookup | undefined,
  id: string,
): string {
  if (!lookup?.byId || !id) return "";
  return categoryName(lookup.byId[id] || "");
}

function refIdAndName(value: unknown): { id: string; name: string } {
  if (typeof value === "string") return { id: value.trim(), name: "" };
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return {
      id: text(row._id),
      name: categoryName(text(row.masterCategoryName) || text(row.name)),
    };
  }
  return { id: "", name: "" };
}

/** Master category for an SHMP production product. Subcategory is the fallback. */
export function inventoryCategoryLabel(
  product: InventoryCategoryProduct,
  lookup?: CategoryNameLookup,
): string {
  const shmpMaster = categoryName(text(product.shmpMasterCategory));
  if (shmpMaster) return shmpMaster;
  const shmpSub = categoryName(text(product.shmpSubCategory));
  if (shmpSub) return shmpSub;
  const direct = categoryName(
    text(product.masterCategoryName) || text(product.categoryName),
  );
  if (direct) return direct;
  if (product.category && typeof product.category === "object") {
    const category = product.category as Record<string, unknown>;
    const master = categoryName(
      text(category.masterCategoryName) || text(category.masterCategory),
    );
    if (master) return master;
    const sub = categoryName(text(category.subCategory));
    if (sub) return sub;
  }
  if (typeof product.category === "string") {
    const named = categoryName(product.category);
    if (named) return named;
  }
  const shmpRef = refIdAndName(product.shmpCategoryId);
  if (shmpRef.name) return shmpRef.name;
  const fromShmp = lookupName(lookup, shmpRef.id);
  if (fromShmp) return fromShmp;
  if (typeof product.category === "string") {
    const fromCategory = lookupName(lookup, product.category);
    if (fromCategory) return fromCategory;
  }
  if (product.category && typeof product.category === "object") {
    const fromCategory = lookupName(
      lookup,
      text((product.category as Record<string, unknown>)._id),
    );
    if (fromCategory) return fromCategory;
  }
  const fromMaster = lookupName(lookup, text(product.masterCategoryId));
  if (fromMaster) return fromMaster;
  return "Uncategorised";
}

function categoryLine(
  product: ShmpStockProduct & InventoryCategoryProduct,
  index: number,
): InventoryCategoryLine {
  const name = text(product.itemName) || "Item";
  const itemCode = text(product.itemRef) || text(product.itemCode);
  const id =
    text(product._id) || text(product.productId) || `${name}|${itemCode}|${index}`;
  return {
    id,
    name,
    itemCode,
    cartons: Number(product.inQty?.amountInCartons) || 0,
    units: Number(product.inQty?.amountInUnits) || 0,
    value: stockLineValue(product),
  };
}

function piecesPerCarton(product: ShmpStockProduct): number {
  const ratio = Number(product.ratio);
  if (Number.isFinite(ratio) && ratio > 0) return ratio;
  const priced = pricedUnitsPerCarton(product);
  return priced > 0 ? priced : 1;
}

/** Selling units in one carton. Same fallback as order pricing. */
function pricedUnitsPerCarton(product: ShmpStockProduct): number {
  const carton = Number(product.cartonRatioValue);
  if (Number.isFinite(carton) && carton > 0) return carton;
  const ratio = Number(product.ratio);
  if (Number.isFinite(ratio) && ratio > 0) return ratio;
  return 0;
}

/**
 * On-hand value of one product.
 * Cartons and leftover pieces are the stock. A carton is worth the selling
 * price times the priced units inside it (the carton ratio), not every piece,
 * unless the price itself is per piece. A carton price is the carton.
 */
export function stockLineValue(product: ShmpStockProduct): number {
  const price = Number(product.sellingPrice) || 0;
  if (!(price > 0)) return 0;
  const cartons = Math.max(0, Number(product.inQty?.amountInCartons) || 0);
  const loose = Math.max(0, Number(product.inQty?.amountInUnits) || 0);
  if (cartons === 0 && loose === 0) return 0;

  const pieces = piecesPerCarton(product);
  const unit = String(product.sellingPriceUnit || "").trim();

  if (unit === "AED/Cartons") {
    return price * (cartons + loose / pieces);
  }
  if (unit === "AED/Piece") {
    return price * (cartons * pieces + loose);
  }

  const pricedPerCarton = pricedUnitsPerCarton(product);
  const unitsPerCarton = pricedPerCarton > 0 ? pricedPerCarton : pieces;
  const piecesPerPricedUnit =
    unitsPerCarton > 0 ? pieces / unitsPerCarton : 1;
  const looseUnits =
    piecesPerPricedUnit > 0 ? loose / piecesPerPricedUnit : loose;
  return price * (cartons * unitsPerCarton + looseUnits);
}

/** On-hand value of SHMP production stock, grouped by category. */
export function shmpInventoryCategoryRows(
  products: Array<ShmpStockProduct & InventoryCategoryProduct>,
  lookup?: CategoryNameLookup,
): SalesCategorySlice[] {
  const grouped = new Map<string, InventoryCategoryLine[]>();
  products.forEach((product, index) => {
    const line = categoryLine(product, index);
    if (line.value <= 0) return;
    const label = inventoryCategoryLabel(product, lookup);
    const rows = grouped.get(label) || [];
    rows.push(line);
    grouped.set(label, rows);
  });
  return [...grouped.entries()]
    .map(([label, lines]) => {
      const seen = new Map<string, number>();
      const productsInCategory = lines
        .map((line) => {
          const count = seen.get(line.id) || 0;
          seen.set(line.id, count + 1);
          return count === 0 ? line : { ...line, id: `${line.id}-${count}` };
        })
        .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
      return {
        key: label,
        label,
        value: productsInCategory.reduce((sum, line) => sum + line.value, 0),
        products: productsInCategory,
      };
    })
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

export function categorySliceTotal(rows: SalesCategorySlice[]): number {
  return rows.reduce((sum, row) => sum + row.value, 0);
}

export type ShmpStockProduct = {
  _id?: string;
  productId?: string;
  source?: unknown;
  ownInventory?: unknown;
  sellingPrice?: number;
  sellingPriceUnit?: string;
  ratio?: number;
  cartonRatioValue?: number;
  inQty?: { amountInCartons?: number; amountInUnits?: number };
};

/** SKU count and stock value. Pass SHMP production products only. */
export function shmpStockSnapshot(products: ShmpStockProduct[]) {
  return {
    skus: products.length,
    value: products.reduce((sum, product) => sum + stockLineValue(product), 0),
  };
}
