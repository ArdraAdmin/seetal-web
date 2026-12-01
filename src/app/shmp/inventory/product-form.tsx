"use client";

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { companyLabel, type CompanyRecord } from "@/lib/api";
import type { CategoryGroup } from "@/lib/categories";
import {
  baseItemCodeOf,
  isStlCompanyLabel,
  SHMP_OWN_SOURCE,
  shmpPackStock,
  type PackStockProduct,
  type ShmpInventoryProduct,
  type ShmpStore,
} from "@/lib/shmp-api";
import { resolveShmpInventoryCategory } from "@/lib/shmp-category-groups";
import { useAuth } from "@/components/AuthProvider";
import { portalFieldVisible } from "@/lib/custom-users";
import { SearchableSelect } from "@/components/SearchableSelect";
import { FieldLabel, TextField } from "@/components/ui";
import {
  CARTON_RATIO_HINT,
  CARTON_RATIO_KINDS,
  derivePiecesPerCarton,
  normalizeShmpUnit,
  packingCountFromProduct,
  packingRatiosFromProduct,
  parseRequiredPackingCount,
  PACKING_INNERS_HINT,
  PACKING_LABELS_HINT,
  PACKING_MASTER_HINT,
  PACKING_OUTERS_HINT,
  selectedPackStockMasterId,
  SELLING_PRICE_UNITS,
  SHMP_UNITS,
  UNIT_RATIO_HINT,
  UNIT_RATIO_KINDS,
  isSellingPriceUnit,
} from "@/lib/shmp-inventory-packing";
import {
  newStoreVisibilityRow,
  pricingRowsFromProfiles,
  storeProfilesFromRows,
  type StoreVisibilityRow,
} from "./store-visibility";

export type PricingRow = StoreVisibilityRow;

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
  cartonWeight: string;
  cartonDimensions: string;
  cbm: string;
  pieceWeight: string;
  pieceDimensions: string;
  pricing: PricingRow[];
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
  cartonWeight: "",
  cartonDimensions: "",
  cbm: "",
  pieceWeight: "",
  pieceDimensions: "",
  pricing: [],
};

export function blankForm(company = ""): ProductFormState {
  return { ...EMPTY_FORM, company, pricing: [] };
}

export function companyIdOf(product: ShmpInventoryProduct) {
  const raw = product.company;
  if (typeof raw === "string") return raw;
  if (raw && typeof raw === "object") return String(raw._id ?? "");
  return "";
}

export function companyNameOf(product: ShmpInventoryProduct) {
  const raw = product.company;
  if (raw && typeof raw === "object") {
    return companyLabel(raw);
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

export function matchCategory(
  product: ShmpInventoryProduct,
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
  product: ShmpInventoryProduct,
  groups: CategoryGroup[],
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
    cartonWeight: measureText(product.cartonWeight),
    cartonDimensions: String(product.cartonDimensions ?? ""),
    cbm: measureText(product.cbm),
    pieceWeight: measureText(product.pieceWeight ?? product.weight),
    pieceDimensions: String(product.pieceDimensions ?? product.dimensions ?? ""),
    pricing: pricingRowsFromProfiles(
      product.storeProfileList,
      product.sellingPrice,
    ),
  };
}

function SelectField({
  label,
  value,
  onChange,
  children,
  required,
  optional,
  disabled,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <FieldLabel
        label={label}
        required={required}
        optional={optional}
        hint={hint}
      />
      <select
        required={required}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-[#f7f5f0] sm:text-sm"
      >
        {children}
      </select>
    </label>
  );
}

function RatioPairField({
  kindLabel,
  kind,
  kindOptions,
  onKindChange,
  value,
  onValueChange,
  hint,
}: {
  kindLabel: string;
  kind: string;
  kindOptions: readonly string[];
  onKindChange: (value: string) => void;
  value: string;
  onValueChange: (value: string) => void;
  hint: string;
}) {
  return (
    <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
      <FieldLabel label={kindLabel} required hint={hint} />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] gap-2">
        <select
          required
          value={kind}
          onChange={(e) => onKindChange(e.target.value)}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
        >
          <option value="">Select</option>
          {kindOptions.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <input
          required
          type="number"
          min={0.0001}
          step="any"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder="Qty"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
        />
      </div>
    </div>
  );
}

function storeLabel(store: { storeName?: string; uid?: string; _id: string }) {
  return store.storeName || store.uid || store._id;
}

function StoreVisibilityEditor({
  pricing,
  stores,
  onChange,
  showPrice,
}: {
  pricing: PricingRow[];
  stores: ShmpStore[];
  onChange: (rows: PricingRow[]) => void;
  showPrice: boolean;
}) {
  const [filter, setFilter] = useState("");
  const knownIds = new Set(stores.map((store) => store._id));
  const selectedIds = new Set(
    pricing.map((row) => row.storeId).filter(Boolean),
  );
  const needle = filter.trim().toLowerCase();
  const listed = stores.filter((store) => {
    if (!needle) return true;
    const hay = `${store.storeName || ""} ${store.uid || ""} ${store.city || ""}`
      .toLowerCase();
    return hay.includes(needle);
  });
  const orphans = pricing.filter((row) => {
    if (!row.storeId || knownIds.has(row.storeId)) return false;
    if (!needle) return true;
    return `${row.storeName} ${row.storeId}`.toLowerCase().includes(needle);
  });

  function updateRow(storeId: string, patch: Partial<PricingRow>) {
    onChange(
      pricing.map((row) =>
        row.storeId === storeId ? { ...row, ...patch } : row,
      ),
    );
  }

  function setVisible(
    storeId: string,
    storeName: string,
    visible: boolean,
  ) {
    if (visible) {
      if (selectedIds.has(storeId)) return;
      onChange([...pricing, newStoreVisibilityRow(storeId, storeName)]);
      return;
    }
    onChange(pricing.filter((row) => row.storeId !== storeId));
  }

  function priceFields(row: PricingRow) {
    return (
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {showPrice ? (
        <TextField
          label="Store price"
          optional
          type="number"
          min={0}
          step="0.01"
          value={row.storePrice}
          onChange={(e) =>
            updateRow(row.storeId, { storePrice: e.target.value })
          }
          placeholder="Uses base selling price"
        />
        ) : null}
        <TextField
          label="Store item code"
          optional
          value={row.storeItemCode}
          onChange={(e) =>
            updateRow(row.storeId, { storeItemCode: e.target.value })
          }
          placeholder="Optional"
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-[13px] font-medium text-slate-700">
          Store visibility
        </p>
        <p className="text-xs text-slate-500">
          Select the stores where this product is visible. Store price is
          optional. The base selling price is used when a store price is left
          blank.
        </p>
      </div>

      {stores.length === 0 && orphans.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line px-3 py-4 text-sm text-slate-500">
          No SHMP stores yet. Add a store before choosing where this product
          is visible.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            Visible in {selectedIds.size}{" "}
            {selectedIds.size === 1 ? "store" : "stores"}
          </p>
          {stores.length > 5 ? (
            <TextField
              label="Find a store"
              optional
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Store name or code"
            />
          ) : null}
          {listed.length === 0 && orphans.length === 0 ? (
            <p className="text-sm text-slate-500">No stores match that search.</p>
          ) : null}
          {listed.map((store) => {
            const row = pricing.find((item) => item.storeId === store._id);
            const selected = Boolean(row);
            const name = storeLabel(store);
            return (
              <div
                key={store._id}
                className="rounded-lg border border-line bg-[#f7f5f0]/40 p-3"
              >
                <label className="flex items-start gap-2 text-sm font-medium text-ink">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={selected}
                    onChange={(e) =>
                      setVisible(store._id, name, e.target.checked)
                    }
                  />
                  <span>
                    {name}
                    {store.city ? (
                      <span className="ml-2 font-normal text-slate-500">
                        {store.city}
                      </span>
                    ) : null}
                  </span>
                </label>
                {selected && row ? priceFields(row) : null}
              </div>
            );
          })}
          {orphans.map((row) => (
            <div
              key={row.key}
              className="rounded-lg border border-line bg-[#f7f5f0]/40 p-3"
            >
              <label className="flex items-start gap-2 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked
                  onChange={(e) =>
                    setVisible(
                      row.storeId,
                      row.storeName || row.storeId,
                      e.target.checked,
                    )
                  }
                />
                <span>{row.storeName || row.storeId}</span>
              </label>
              {priceFields(row)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export type BuiltInventoryPayload =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; error: string };

export function buildPayload(
  form: ProductFormState,
  groups: CategoryGroup[],
  options?: { requireSellingPriceUnit?: boolean },
): BuiltInventoryPayload {
  const category = resolveShmpInventoryCategory(
    form.category,
    form.subCategory,
    groups,
  );
  if (!category.ok) return category;
  if (!form.company) return { ok: false, error: "Select a company" };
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
  const labels = parseRequiredPackingCount(form.packingLabels, "Labels");
  if (!labels.ok) return labels;
  const inners = parseRequiredPackingCount(form.packingInners, "Inners (Boxes)");
  if (!inners.ok) return inners;
  const outers = parseRequiredPackingCount(form.packingOuters, "Outers (Cartons)");
  if (!outers.ok) return outers;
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
      company: form.company,
      companyId: form.company,
      unit: normalizeShmpUnit(form.unit),
      unitRatioKind: form.unitRatioKind,
      unitRatioValue,
      cartonRatioKind: form.cartonRatioKind,
      cartonRatioValue,
      packingLabels: labels.value,
      packingInners: inners.value,
      packingOuters: outers.value,
      packStockMaster: form.packStockMaster.trim(),
      ratio,
      amountInUnits: Number(form.amountInUnits) || 0,
      sellingPrice: Number(form.sellingPrice) || 0,
      ...(isSellingPriceUnit(sellingPriceUnit) ? { sellingPriceUnit } : {}),
      isDisplay: form.isDisplay,
      description: form.description.trim() || undefined,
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

export function ProductFields({
  form,
  setForm,
  groups,
  companies,
  stores,
  loadingCategories,
  loadingCompanies,
  productId = "",
  packStockMasterLabel = "",
}: {
  form: ProductFormState;
  setForm: Dispatch<SetStateAction<ProductFormState>>;
  groups: CategoryGroup[];
  companies: CompanyRecord[];
  stores: ShmpStore[];
  loadingCategories: boolean;
  loadingCompanies: boolean;
  productId?: string;
  packStockMasterLabel?: string;
}) {
  const { user } = useAuth();
  const showPrice = portalFieldVisible(user?.customAccess, "shmp", "inventory", "selling-price");
  const showQty = portalFieldVisible(user?.customAccess, "shmp", "inventory", "quantity");
  const [masters, setMasters] = useState<PackStockProduct[]>([]);
  const [mastersLoading, setMastersLoading] = useState(false);
  const [mastersError, setMastersError] = useState<string | null>(null);

  useEffect(() => {
    const companyId = form.company;
    if (!companyId) {
      setMasters([]);
      setMastersError(null);
      setMastersLoading(false);
      return;
    }
    let cancelled = false;
    setMastersLoading(true);
    void shmpPackStock(companyId)
      .then((next) => {
        if (cancelled) return;
        setMasters(next.products);
        setMastersError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setMasters([]);
        setMastersError(
          err instanceof Error ? err.message : "Could not load RM masters",
        );
      })
      .finally(() => {
        if (!cancelled) setMastersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [form.company]);
  const selectedGroup = useMemo(
    () =>
      groups.find(
        (group) =>
          group.masterCategoryId === form.category ||
          group.name === form.category,
      ) || null,
    [groups, form.category],
  );

  const subOptions = useMemo(
    () =>
      [...(selectedGroup?.items ?? [])]
        .filter((item) => String(item.subCategory || "").trim())
        .sort((a, b) =>
          String(a.subCategory || "").localeCompare(String(b.subCategory || "")),
        ),
    [selectedGroup],
  );

  const formCompanies = useMemo(
    () => companies.filter((company) => !isStlCompanyLabel(company)),
    [companies],
  );

  const masterOptions = useMemo(() => {
    const rows = masters
      .filter((master) => master._id !== productId)
      .map((master) => ({
        id: master._id,
        label: master.itemName || master.itemRef || "Product",
        searchText: master.itemRef || "",
      }));
    if (
      form.packStockMaster &&
      !rows.some((row) => row.id === form.packStockMaster)
    ) {
      rows.unshift({
        id: form.packStockMaster,
        label: packStockMasterLabel || "Selected RM master",
        searchText: packStockMasterLabel,
      });
    }
    return rows;
  }, [form.packStockMaster, masters, packStockMasterLabel, productId]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <TextField
          label="Item code"
          required
          value={form.itemRef}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, itemRef: e.target.value }))
          }
        />
        <TextField
          label="Item name"
          required
          value={form.itemName}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, itemName: e.target.value }))
          }
        />
        <TextField
          label="Barcode"
          value={form.barCode}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, barCode: e.target.value }))
          }
        />
        <TextField
          label="Base item code"
          optional
          value={form.baseItemCode}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, baseItemCode: e.target.value }))
          }
        />
        <SelectField
          label="Category"
          required
          value={form.category}
          onChange={(value) =>
            setForm((prev) => ({ ...prev, category: value, subCategory: "" }))
          }
        >
          <option value="">
            {loadingCategories ? "Loading categories…" : "Select category"}
          </option>
          {groups.map((group) => (
            <option
              key={group.masterCategoryId || group.name}
              value={group.masterCategoryId || group.name}
            >
              {group.name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Sub-category"
          optional
          disabled={!selectedGroup || loadingCategories}
          value={form.subCategory}
          onChange={(value) =>
            setForm((prev) => ({ ...prev, subCategory: value }))
          }
        >
          <option value="">
            {loadingCategories
              ? "Loading categories…"
              : selectedGroup
                ? "No sub-category"
                : "Select a category first"}
          </option>
          {form.subCategory &&
          !subOptions.some(
            (item) => (item._id || item.subCategory) === form.subCategory,
          ) ? (
            <option value={form.subCategory}>Current sub-category</option>
          ) : null}
          {subOptions.map((item) => (
            <option
              key={item._id || item.subCategory}
              value={item._id || item.subCategory}
            >
              {item.subCategory || "Sub-category"}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Company"
          required
          disabled={loadingCompanies}
          value={form.company}
          onChange={(value) => setForm((prev) => ({ ...prev, company: value }))}
        >
          <option value="">
            {loadingCompanies ? "Loading companies…" : "Select company"}
          </option>
          {form.company &&
          !formCompanies.some((company) => company._id === form.company) ? (
            <option value={form.company}>Current company</option>
          ) : null}
          {formCompanies.map((company) => (
            <option key={company._id} value={company._id}>
              {companyLabel(company)}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Unit"
          required
          value={form.unit}
          onChange={(value) => setForm((prev) => ({ ...prev, unit: value }))}
        >
          <option value="">Select unit</option>
          {form.unit && !SHMP_UNITS.includes(form.unit as (typeof SHMP_UNITS)[number]) ? (
            <option value={form.unit}>{form.unit}</option>
          ) : null}
          {SHMP_UNITS.map((unit) => (
            <option key={unit} value={unit}>
              {unit}
            </option>
          ))}
        </SelectField>
        <RatioPairField
          kindLabel="Unit ratio"
          kind={form.unitRatioKind}
          kindOptions={UNIT_RATIO_KINDS}
          onKindChange={(unitRatioKind) =>
            setForm((prev) => ({ ...prev, unitRatioKind }))
          }
          value={form.unitRatioValue}
          onValueChange={(unitRatioValue) =>
            setForm((prev) => ({ ...prev, unitRatioValue }))
          }
          hint={UNIT_RATIO_HINT}
        />
        <RatioPairField
          kindLabel="Carton ratio"
          kind={form.cartonRatioKind}
          kindOptions={CARTON_RATIO_KINDS}
          onKindChange={(cartonRatioKind) =>
            setForm((prev) => ({ ...prev, cartonRatioKind }))
          }
          value={form.cartonRatioValue}
          onValueChange={(cartonRatioValue) =>
            setForm((prev) => ({ ...prev, cartonRatioValue }))
          }
          hint={CARTON_RATIO_HINT}
        />
        {showQty ? (
          <TextField
            label="Amount in units"
            required
            type="number"
            min={0}
            value={form.amountInUnits}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, amountInUnits: e.target.value }))
            }
          />
        ) : null}
        {showPrice ? (
          <div className="space-y-1.5 sm:col-span-2">
            <FieldLabel label="Base selling price" required />
            <div className="grid grid-cols-[minmax(0,1fr)_11.5rem] gap-2">
              <input
                required
                aria-label="Base selling price"
                type="number"
                min={0}
                step="0.01"
                value={form.sellingPrice}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, sellingPrice: e.target.value }))
                }
                className="w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
              />
              <select
                required
                aria-label="Base selling price unit"
                value={form.sellingPriceUnit}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    sellingPriceUnit: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
              >
                <option value="">Select</option>
                {form.sellingPriceUnit &&
                !isSellingPriceUnit(form.sellingPriceUnit) ? (
                  <option value={form.sellingPriceUnit}>
                    {form.sellingPriceUnit}
                  </option>
                ) : null}
                {SELLING_PRICE_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : null}
        <TextField
          label="Description"
          optional
          value={form.description}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, description: e.target.value }))
          }
        />
        <TextField
          label="Carton weight"
          optional
          type="number"
          min={0}
          step="0.01"
          value={form.cartonWeight}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, cartonWeight: e.target.value }))
          }
        />
        <TextField
          label="Carton dimensions"
          optional
          value={form.cartonDimensions}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, cartonDimensions: e.target.value }))
          }
          placeholder="L x W x H"
        />
        <TextField
          label="CBM"
          optional
          type="number"
          min={0}
          step="0.0001"
          value={form.cbm}
          onChange={(e) => setForm((prev) => ({ ...prev, cbm: e.target.value }))}
        />
        <TextField
          label="Piece weight"
          optional
          type="number"
          min={0}
          step="0.01"
          value={form.pieceWeight}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, pieceWeight: e.target.value }))
          }
        />
        <TextField
          label="Piece dimensions"
          optional
          value={form.pieceDimensions}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, pieceDimensions: e.target.value }))
          }
          placeholder="L x W x H"
        />
        <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.isDisplay}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, isDisplay: e.target.checked }))
            }
          />
          Display in catalog
        </label>
      </div>

      <div className="space-y-3 border-t border-line pt-4">
        <div>
          <h3 className="text-sm font-semibold text-ink">Packing per carton</h3>
          <p className="text-xs text-slate-500">
            Counts for one carton of this item. A label check deducts them from
            the RM master below.
          </p>
        </div>
        <SearchableSelect
          label="RM master"
          optional
          disabled={!form.company || mastersLoading}
          value={form.packStockMaster}
          placeholder={
            mastersLoading ? "Loading RM masters…" : "Search RM masters"
          }
          emptyOption={{ id: "", label: "This item" }}
          options={masterOptions}
          onChange={(packStockMaster) =>
            setForm((prev) => ({ ...prev, packStockMaster }))
          }
        />
        <p className="text-xs text-slate-500">{PACKING_MASTER_HINT}</p>
        {mastersError ? (
          <p className="text-xs text-red-700">{mastersError}</p>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            label="Labels"
            required
            type="number"
            min={0}
            step="1"
            hint={PACKING_LABELS_HINT}
            value={form.packingLabels}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, packingLabels: e.target.value }))
            }
          />
          <TextField
            label="Inners (Boxes)"
            required
            type="number"
            min={0}
            step="1"
            hint={PACKING_INNERS_HINT}
            value={form.packingInners}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, packingInners: e.target.value }))
            }
          />
          <TextField
            label="Outers (Cartons)"
            required
            type="number"
            min={0}
            step="1"
            hint={PACKING_OUTERS_HINT}
            value={form.packingOuters}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, packingOuters: e.target.value }))
            }
          />
        </div>
      </div>

      <div>
        <StoreVisibilityEditor
          showPrice={showPrice}
          pricing={form.pricing}
          stores={stores}
          onChange={(pricing) => setForm((prev) => ({ ...prev, pricing }))}
        />
      </div>
    </div>
  );
}
