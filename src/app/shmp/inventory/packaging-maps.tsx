"use client";

import { SearchableSelect } from "@/components/SearchableSelect";
import { SecondaryButton, TextField } from "@/components/ui";
import { PACKAGING_KIND_META, type PackagingKind, type PackagingMapDraft } from "@/lib/packaging";
import type { PackagingItemRecord } from "@/lib/shmp-api";

function optionLabel(item: Pick<PackagingItemRecord, "itemNumber" | "name" | "kind">) {
  const kind = PACKAGING_KIND_META[item.kind as PackagingKind]?.singular || item.kind;
  return `${kind} · ${item.itemNumber} · ${item.name}`;
}

export function PackagingMapEditor({
  items,
  loading,
  rows,
  onChange,
}: {
  items: PackagingItemRecord[];
  loading: boolean;
  rows: PackagingMapDraft[];
  onChange: (rows: PackagingMapDraft[]) => void;
}) {
  const options = items.map((item) => ({
    id: item._id,
    label: optionLabel(item),
    searchText: `${item.itemNumber} ${item.name} ${item.kind}`,
  }));

  function update(index: number, patch: Partial<PackagingMapDraft>) {
    onChange(rows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));
  }

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">Packaging per carton</h3>
        <p className="text-xs text-slate-500">
          A label check multiplies these quantities by the approved carton count and deducts that stock.
        </p>
      </div>
      {rows.map((row, index) => (
        <div key={`${row.itemId}-${index}`} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
          <SearchableSelect
            label={index === 0 ? "Carton, label, or box" : "Packaging"}
            value={row.itemId}
            options={options}
            placeholder={loading ? "Loading packaging…" : "Search packaging"}
            disabled={loading}
            onChange={(itemId) => update(index, { itemId })}
          />
          <TextField
            label="Qty per carton"
            required
            type="number"
            min={0}
            step="0.01"
            value={row.quantity}
            onChange={(event) => update(index, { quantity: event.target.value })}
          />
          <div className="flex items-end">
            <SecondaryButton
              type="button"
              onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
            >
              Remove
            </SecondaryButton>
          </div>
        </div>
      ))}
      <SecondaryButton
        type="button"
        onClick={() => onChange([...rows, { itemId: "", quantity: "1" }])}
      >
        Add packaging
      </SecondaryButton>
      {!loading && items.length === 0 ? (
        <p className="text-xs text-slate-500">
          Create cartons, labels, and boxes in the RM store before mapping them here.
        </p>
      ) : null}
    </div>
  );
}
