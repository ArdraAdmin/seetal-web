"use client";

import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { companyLabel, type CompanyRecord } from "@/lib/api";
import type { CategoryGroup } from "@/lib/categories";
import {
  shmpPackagingItems,
  type PackagingItemRecord,
  type ShmpStore,
} from "@/lib/shmp-api";
import { useAuth } from "@/components/AuthProvider";
import { portalFieldVisible } from "@/lib/custom-users";
import { FieldLabel, TextField } from "@/components/ui";
import {
  CARTON_RATIO_HINT,
  CARTON_RATIO_KINDS,
  SELLING_PRICE_UNITS,
  SHMP_UNITS,
  UNIT_RATIO_HINT,
  UNIT_RATIO_KINDS,
  isSellingPriceUnit,
} from "@/lib/shmp-inventory-packing";
import { PRODUCT_NOTES_MAX } from "@/lib/product-notes";
import { newStoreVisibilityRow } from "./store-visibility";
import { PackagingMapEditor } from "./packaging-maps";
import {
  type PricingRow,
  type ProductFormState,
} from "./product-form-state";

export {
  EMPTY_FORM,
  blankForm,
  buildPayload,
  companyIdOf,
  companyNameOf,
  formFromProduct,
  matchCategory,
  storeIdOf,
  storeNameOf,
  type BuiltInventoryPayload,
  type PricingRow,
  type ProductFormState,
} from "./product-form-state";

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

export function ProductFields({
  form,
  setForm,
  groups,
  companies,
  stores,
  loadingCategories,
}: {
  form: ProductFormState;
  setForm: Dispatch<SetStateAction<ProductFormState>>;
  groups: CategoryGroup[];
  companies: CompanyRecord[];
  stores: ShmpStore[];
  loadingCategories: boolean;
  loadingCompanies?: boolean;
}) {
  const { user } = useAuth();
  const showPrice = portalFieldVisible(user?.customAccess, "shmp", "inventory", "selling-price");
  const showQty = portalFieldVisible(user?.customAccess, "shmp", "inventory", "quantity");
  const [packagingItems, setPackagingItems] = useState<PackagingItemRecord[]>([]);
  const [packagingLoading, setPackagingLoading] = useState(false);
  const [packagingError, setPackagingError] = useState<string | null>(null);
  const formCompanies = useMemo(
    () =>
      companies.filter((company) => {
        const token = `${company.prefix || ""} ${company.name || ""}`
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        return token.includes("shmp") && !token.includes("sarvah");
      }),
    [companies],
  );

  useEffect(() => {
    const companyId = formCompanies[0]?._id || "";
    if (!companyId) {
      setPackagingItems([]);
      setPackagingError(null);
      setPackagingLoading(false);
      return;
    }
    let cancelled = false;
    setPackagingLoading(true);
    void shmpPackagingItems(companyId)
      .then((next) => {
        if (cancelled) return;
        setPackagingItems(next);
        setPackagingError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPackagingItems([]);
        setPackagingError(
          err instanceof Error ? err.message : "Could not load packaging",
        );
      })
      .finally(() => {
        if (!cancelled) setPackagingLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [formCompanies]);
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
          disabled
          value={formCompanies[0]?._id || form.company}
          onChange={() => undefined}
        >
          <option value={formCompanies[0]?._id || form.company}>
            {formCompanies[0] ? companyLabel(formCompanies[0]) : "SHMP"}
          </option>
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
        <label className="block space-y-1.5 sm:col-span-2 lg:col-span-3">
          <FieldLabel label="Notes" optional />
          <textarea
            value={form.notes}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, notes: e.target.value }))
            }
            rows={4}
            maxLength={PRODUCT_NOTES_MAX}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
            placeholder="Optional notes for this item"
          />
        </label>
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

      <PackagingMapEditor
        items={packagingItems}
        loading={packagingLoading}
        rows={form.packagingMaps}
        onChange={(packagingMaps) => setForm((prev) => ({ ...prev, packagingMaps }))}
      />
      {packagingError ? <p className="text-xs text-red-700">{packagingError}</p> : null}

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
