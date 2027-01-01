import type { CategoryGroup } from "@/lib/categories";
import { resolveShmpInventoryCategory } from "@/lib/shmp-category-groups";
import {
  derivePiecesPerCarton,
  isSellingPriceUnit,
  normalizeShmpUnit,
  packingCountFromProduct,
  packingRatiosFromProduct,
  parseRequiredPackingCount,
  selectedPackStockMasterId,
} from "@/lib/shmp-inventory-packing";
import {
  normalizeProductNotes,
  notesFromProduct,
  productNotesError,
} from "@/lib/product-notes";
import { parsePackagingMaps, type PackagingMapDraft } from "@/lib/packaging";
import {
  pricingRowsFromProfiles,
  storeProfilesFromRows,
  type StoreVisibilityRow,
} from "./store-visibility";

const SHMP_OWN_SOURCE = "shmp-production";

export type PricingRow = StoreVisibilityRow;

export type ShmpFormProduct = {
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
  masterCategoryId?: string;
  category?: string | { _id?: string; subCategory?: string };
  company?: string | { _id?: string; name?: string; prefix?: string };
  inQty?: { amountInCartons?: number; amountInUnits?: number };
  storeProfileList?: Array<{
    store?: string | { _id?: string; storeName?: string };
    storePrice?: number;
    storeItemCode?: string;
    isDisplayed?: boolean;
  }>;
};

export type ShmpFormPackagingMap = {
  itemId: string;
  quantity: number;
};

export type ProductFormState = {
  itemRef: string;
  itemName: string;
  barCode: string;
  baseItemCode: string;
  category: string;
  subCategory: string;
  company: string;
  unit: string;
  unitRatioKind: string;
  unitRatioValue: string;
  cartonRatioKind: string;
  cartonRatioValue: string;
  packingLabels: string;
  packingInners: string;
  packingOuters: string;
  packStockMaster: string;
  amountInUnits: string;
  sellingPrice: string;
  sellingPriceUnit: string;
  isDisplay: boolean;
  description: string;
  notes: string;
  cartonWeight: string;
  cartonDimensions: string;
  cbm: string;
  pieceWeight: string;
  pieceDimensions: string;
  pricing: PricingRow[];
  packagingMaps: PackagingMapDraft[];
};

export const EMPTY_FORM: ProductFormState = {
  itemRef: "",
  itemName: "",
  barCode: "",
  baseItemCode: "",
  category: "",
  subCategory: "",
  company: "",
  unit: "",
  unitRatioKind: "",
  unitRatioValue: "",
  cartonRatioKind: "",
  cartonRatioValue: "",
  packingLabels: "",
  packingInners: "",
  packingOuters: "",
  packStockMaster: "",
  amountInUnits: "0",
  sellingPrice: "0",
  sellingPriceUnit: "",
  isDisplay: true,
  description: "",
  notes: "",
  cartonWeight: "",
  cartonDimensions: "",
  cbm: "",
  pieceWeight: "",
  pieceDimensions: "",
  pricing: [],
  packagingMaps: [],
};

export function blankForm(company = ""): ProductFormState {
  return { ...EMPTY_FORM, company, pricing: [] };
}

export function companyIdOf(product: ShmpFormProduct) {
  const raw = product.company;
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object") return String(raw._id ?? "");
  return "";
}

export function companyNameOf(product: ShmpFormProduct) {
  const raw = product.company;
  if (raw && typeof raw === "object") {
    return String(raw.name ?? "").trim() || String(raw.prefix ?? "").trim() || "Company";
  }
  return "";
}

export function storeIdOf(
  store: string | { _id?: string; storeName?: string } | undefined,
) {
  if (!store) return "";
  if (typeof store === "string") return store;
  return String(store._id ?? "");
}

export function storeNameOf(
  store: string | { _id?: string; storeName?: string } | undefined,
) {
  if (!store || typeof store === "string") return "";
  return String(store.storeName ?? "");
}

function measureText(value: unknown) {
  if (value == null || value === "") return "";
  const amount = Number(value);
  return Number.isFinite(amount) ? String(amount) : "";
}

function asCategoryId(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && "_id" in (value as object)) {
    return String((value as { _id?: unknown })._id ?? "");
  }
  return "";
}

function baseItemCodeOf(product: {
  baseItemCode?: unknown;
  itemCode?: unknown;
}) {
  return String(product.baseItemCode ?? product.itemCode ?? "").trim();
}

export function matchCategory(
  product: ShmpFormProduct,
  groups: CategoryGroup[],
) {
  const same = (a?: string, b?: string) =>
    String(a || "")
      .trim()
      .toLowerCase() ===
    String(b || "")
      .trim()
      .toLowerCase();

  const shmpMaster = String(product.shmpMasterCategory ?? "").trim();
  const shmpSubName = String(product.shmpSubCategory ?? "").trim();
  const shmpSubId = String(product.shmpCategoryId ?? "").trim();
  if (shmpMaster || shmpSubName || shmpSubId) {
    const group =
      groups.find(
        (entry) =>
          same(entry.name, shmpMaster) ||
          same(entry.masterCategoryId, shmpMaster),
      ) ||
      groups.find((entry) =>
        entry.items.some((item) => item._id && item._id === shmpSubId),
      );
    const subItem = shmpSubName
      ? group?.items.find((item) => item._id && item._id === shmpSubId) ||
        group?.items.find((item) => same(item.subCategory, shmpSubName))
      : undefined;
    return {
      category: group?.masterCategoryId || group?.name || shmpMaster,
      subCategory: shmpSubName ? subItem?._id || shmpSubId : "",
      categoryName: group?.name || shmpMaster,
      subCategoryName: shmpSubName,
    };
  }

  const nested =
    typeof product.category === "object" && product.category
      ? product.category
      : null;
  const subId = asCategoryId(nested) || asCategoryId(product.category);
  const subName = String(nested?.subCategory ?? "");
  const masterHint = String(product.masterCategoryId ?? "");

  for (const group of groups) {
    const item =
      group.items.find((entry) => entry._id && entry._id === subId) ||
      (subName
        ? group.items.find((entry) => same(entry.subCategory, subName))
        : undefined);
    if (item) {
      return {
        category: group.masterCategoryId || group.name,
        subCategory: item._id || item.subCategory || "",
        categoryName: group.name,
        subCategoryName: item.subCategory || "",
      };
    }
  }

  const group = groups.find(
    (entry) =>
      entry.masterCategoryId === masterHint || entry.name === masterHint,
  );
  if (group) {
    return {
      category: group.masterCategoryId || group.name,
      subCategory: subId,
      categoryName: group.name,
      subCategoryName: subName || subId,
    };
  }

  return {
    category: masterHint,
    subCategory: subId,
    categoryName: masterHint || subName,
    subCategoryName: subName || subId,
  };
}

export function formFromProduct(
  product: ShmpFormProduct,
  groups: CategoryGroup[],
  packagingMaps: ShmpFormPackagingMap[] = [],
): ProductFormState {
  const matched = matchCategory(product, groups);
  const ratios = packingRatiosFromProduct(product);
  const ratio =
    derivePiecesPerCarton(
      ratios.unitRatioKind,
      Number(ratios.unitRatioValue),
      ratios.cartonRatioKind,
      Number(ratios.cartonRatioValue),
    ) || Number(product.ratio ?? 1) || 1;
  const amountInUnits =
    (product.inQty?.amountInCartons ?? 0) * ratio +
    (product.inQty?.amountInUnits ?? 0);
  const unit = normalizeShmpUnit(product.unit) || String(product.unit ?? "");

  return {
    itemRef: String(product.itemRef ?? ""),
    itemName: String(product.itemName ?? ""),
    barCode: String(product.barCode ?? product.barcode ?? ""),
    baseItemCode: baseItemCodeOf(product),
    category: matched.category,
    subCategory: matched.subCategory,
    company: companyIdOf(product),
    unit,
    unitRatioKind: ratios.unitRatioKind,
    unitRatioValue: ratios.unitRatioValue,
    cartonRatioKind: ratios.cartonRatioKind,
    cartonRatioValue: ratios.cartonRatioValue,
    packingLabels: packingCountFromProduct(product.packingLabels),
    packingInners: packingCountFromProduct(product.packingInners),
    packingOuters: packingCountFromProduct(product.packingOuters),
    packStockMaster: selectedPackStockMasterId(
      product._id,
      product.packStockMaster,
    ),
    amountInUnits: String(amountInUnits),
    sellingPrice: String(product.sellingPrice ?? 0),
    sellingPriceUnit: String(product.sellingPriceUnit ?? ""),
    isDisplay: Boolean(product.isDisplay ?? true),
    description: String(product.description ?? ""),
    notes: notesFromProduct(product),
    cartonWeight: measureText(product.cartonWeight),
    cartonDimensions: String(product.cartonDimensions ?? ""),
    cbm: measureText(product.cbm),
    pieceWeight: measureText(product.pieceWeight ?? product.weight),
    pieceDimensions: String(product.pieceDimensions ?? product.dimensions ?? ""),
    pricing: pricingRowsFromProfiles(
      product.storeProfileList,
      product.sellingPrice,
    ),
    packagingMaps: packagingMaps.map((row) => ({
      itemId: row.itemId,
      quantity: String(row.quantity),
    })),
  };
}

export type BuiltInventoryPayload =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: string };

function packingCountOrZero(value: string, label: string) {
  if (String(value ?? "").trim() === "") return { ok: true as const, value: 0 };
  return parseRequiredPackingCount(value, label);
}

export function buildPayload(
  form: ProductFormState,
  groups: CategoryGroup[],
  options?: { requireSellingPriceUnit?: boolean; companyId?: string },
): BuiltInventoryPayload {
  const category = resolveShmpInventoryCategory(
    form.category,
    form.subCategory,
    groups,
  );
  if (!category.ok) return category;
  const companyId = String(options?.companyId || form.company || "").trim();
  if (!companyId) return { ok: false, error: "SHMP company was not found" };
  if (!form.itemRef.trim()) return { ok: false, error: "Item code is required" };
  if (!form.itemName.trim()) return { ok: false, error: "Item name is required" };
  if (!normalizeShmpUnit(form.unit)) {
    return { ok: false, error: "Unit must be Pcs, Sets, or Box" };
  }
  if (!form.unitRatioKind.trim()) {
    return { ok: false, error: "Select a unit ratio (Pcs, Pcs/Set, or Pcs/Box)" };
  }
  if (!form.cartonRatioKind.trim()) {
    return {
      ok: false,
      error: "Select a carton ratio (Pcs/Ctn, Sets/Ctn, or Box/Ctn)",
    };
  }
  const unitRatioValue = Number(form.unitRatioValue);
  if (!Number.isFinite(unitRatioValue) || unitRatioValue <= 0) {
    return { ok: false, error: "Unit ratio must be a positive number" };
  }
  const cartonRatioValue = Number(form.cartonRatioValue);
  if (!Number.isFinite(cartonRatioValue) || cartonRatioValue <= 0) {
    return { ok: false, error: "Carton ratio must be a positive number" };
  }
  const labels = packingCountOrZero(form.packingLabels, "Labels");
  if (!labels.ok) return labels;
  const inners = packingCountOrZero(form.packingInners, "Inners (Boxes)");
  if (!inners.ok) return inners;
  const outers = packingCountOrZero(form.packingOuters, "Outers (Cartons)");
  if (!outers.ok) return outers;
  const packagingMaps = parsePackagingMaps(form.packagingMaps);
  if (!packagingMaps.ok) return packagingMaps;
  const requireSellingPriceUnit = options?.requireSellingPriceUnit !== false;
  const sellingPriceUnit = form.sellingPriceUnit.trim();
  if (requireSellingPriceUnit && !isSellingPriceUnit(sellingPriceUnit)) {
    return {
      ok: false,
      error:
        "Select whether the base selling price is AED/Set, AED/Piece, AED/Cartons, or AED/Box",
    };
  }
  if (sellingPriceUnit && !isSellingPriceUnit(sellingPriceUnit)) {
    return {
      ok: false,
      error:
        "Base selling price unit must be AED/Set, AED/Piece, AED/Cartons, or AED/Box",
    };
  }
  const notesError = productNotesError(form.notes);
  if (notesError) return { ok: false, error: notesError };

  const profiles = storeProfilesFromRows(form.pricing);
  if (!profiles.ok) return profiles;
  const storeProfiles = profiles.profiles;

  const baseItemCode = form.baseItemCode.trim();
  const ratio = derivePiecesPerCarton(
    form.unitRatioKind,
    unitRatioValue,
    form.cartonRatioKind,
    cartonRatioValue,
  );

  return {
    ok: true,
    data: {
      itemRef: form.itemRef.trim(),
      baseItemCode: baseItemCode || undefined,
      itemCode: baseItemCode || undefined,
      itemName: form.itemName.trim(),
      barCode: form.barCode.trim(),
      barcode: form.barCode.trim(),
      shmpMasterCategory: category.shmpMasterCategory,
      shmpCategoryId: category.shmpCategoryId,
      company: companyId,
      companyId,
      unit: normalizeShmpUnit(form.unit),
      unitRatioKind: form.unitRatioKind,
      unitRatioValue,
      cartonRatioKind: form.cartonRatioKind,
      cartonRatioValue,
      packingLabels: labels.value,
      packingInners: inners.value,
      packingOuters: outers.value,
      packagingMaps: packagingMaps.value,
      ratio,
      amountInUnits: Number(form.amountInUnits) || 0,
      sellingPrice: Number(form.sellingPrice) || 0,
      ...(isSellingPriceUnit(sellingPriceUnit) ? { sellingPriceUnit } : {}),
      isDisplay: form.isDisplay,
      description: form.description.trim() || undefined,
      notes: normalizeProductNotes(form.notes),
      cartonWeight: form.cartonWeight.trim() === "" ? "" : Number(form.cartonWeight),
      cartonDimensions: form.cartonDimensions.trim(),
      cbm: form.cbm.trim() === "" ? "" : Number(form.cbm),
      pieceWeight: form.pieceWeight.trim() === "" ? "" : Number(form.pieceWeight),
      pieceDimensions: form.pieceDimensions.trim(),
      storeProfiles,
      source: SHMP_OWN_SOURCE,
      ownInventory: true,
    },
  };
}
