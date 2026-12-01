"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PrimaryButton } from "@/components/ui";
import {
  shmpInventory,
  shmpSetPackagingUsage,
  type PackagingDetail,
} from "@/lib/shmp-api";

type Choice = {
  _id: string;
  itemName?: string;
  itemRef?: string;
  baseItemCode?: string;
  barCode?: string;
  barcode?: string;
};

function usageKey(rows: Array<{ productId: string; quantity: number | string }>) {
  return rows
    .map((row) => `${row.productId}:${Number(row.quantity)}`)
    .sort()
    .join("|");
}

function choiceFromUsed(row: PackagingDetail["usedBy"][number]): Choice {
  return {
    _id: row.productId,
    itemName: row.itemName || "Item",
    itemRef: row.itemRef,
  };
}

export function PackagingInventoryUsage({
  companyId,
  itemId,
  noun,
  usedBy,
  canEdit,
  onSaved,
  onError,
}: {
  companyId: string;
  itemId: string;
  noun: string;
  usedBy: PackagingDetail["usedBy"];
  canEdit: boolean;
  onSaved: (detail: PackagingDetail) => Promise<void>;
  onError: (message: string) => void;
}) {
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [catalog, setCatalog] = useState<Choice[]>([]);
  const [remote, setRemote] = useState<{ term: string; rows: Choice[] } | null>(null);
  const [capped, setCapped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>(() =>
    Object.fromEntries(usedBy.map((row) => [row.productId, String(row.quantity)])),
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;
    setLoading(true);
    void shmpInventory({ companyId, limit: "1000" })
      .then((rows) => {
        if (cancelled) return;
        setCatalog(rows);
        setCapped(rows.length >= 1000);
        setLoadError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load inventory");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  useEffect(() => {
    const term = query.trim();
    if (!capped || term.length < 1) {
      setRemote(null);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void shmpInventory({ companyId, limit: "1000", q: term })
        .then((rows) => {
          if (!cancelled) setRemote({ term, rows });
        })
        .catch(() => {
          if (!cancelled) setRemote({ term, rows: [] });
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [capped, companyId, query]);

  const catalogWithLinks = useMemo(() => {
    const byId = new Map(catalog.map((product) => [product._id, product]));
    for (const row of usedBy) {
      if (!byId.has(row.productId)) byId.set(row.productId, choiceFromUsed(row));
    }
    return [...byId.values()].sort((a, b) =>
      String(a.itemName || "").localeCompare(String(b.itemName || "")),
    );
  }, [catalog, usedBy]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (capped && term && remote?.term === query.trim()) return remote.rows;
    if (!term) return catalogWithLinks;
    return catalogWithLinks.filter((product) =>
      [product.itemName, product.itemRef, product.baseItemCode, product.barCode, product.barcode]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [capped, query, remote, catalogWithLinks]);

  const selectedCount = Object.keys(selected).length;
  const visibleSelected = visible.filter((product) => selected[product._id] != null).length;
  const allVisible = visible.length > 0 && visibleSelected === visible.length;
  const savedKey = usageKey(usedBy);
  const dirty = usageKey(Object.entries(selected).map(([productId, quantity]) => ({ productId, quantity }))) !== savedKey;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = visibleSelected > 0 && !allVisible;
    }
  }, [visibleSelected, allVisible]);

  function toggleAll(checked: boolean) {
    setSelected((current) => {
      const next = { ...current };
      for (const product of visible) {
        if (checked) {
          if (next[product._id] == null) next[product._id] = "1";
        } else {
          delete next[product._id];
        }
      }
      return next;
    });
  }

  function toggleOne(productId: string, checked: boolean) {
    setSelected((current) => {
      const next = { ...current };
      if (checked) next[productId] = next[productId] || "1";
      else delete next[productId];
      return next;
    });
  }

  async function save() {
    const products = Object.entries(selected).map(([productId, quantity]) => ({
      productId,
      quantity: Number(quantity),
    }));
    if (products.some((row) => !Number.isFinite(row.quantity) || row.quantity <= 0)) {
      onError("Quantity per carton must be a positive number");
      return;
    }
    setSaving(true);
    try {
      const next = await shmpSetPackagingUsage(itemId, products);
      await onSaved(next);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save the inventory links");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="border-t border-line pt-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">Used by inventory</h3>
          <p className="mt-1 text-xs text-slate-500">
            Checked items use this {noun}. Quantity is how many are used for each ordered carton.
          </p>
        </div>
        {canEdit ? (
          <PrimaryButton type="button" disabled={!dirty || saving} onClick={() => void save()}>
            {saving ? "Saving…" : "Save selection"}
          </PrimaryButton>
        ) : null}
      </div>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search products"
        className="mt-3 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
      />

      {loading ? <p className="mt-3 text-sm text-slate-500">Loading inventory…</p> : null}
      {loadError ? <p className="mt-3 text-sm text-red-700">{loadError}</p> : null}

      {!loading && !loadError ? (
        <div className="mt-3 overflow-hidden rounded-lg border border-line">
          <label className="flex items-center gap-3 border-b border-line bg-[#f7f5f0] px-3 py-2 text-sm">
            <input
              ref={selectAllRef}
              type="checkbox"
              className="h-4 w-4 accent-brand"
              checked={allVisible}
              disabled={!canEdit || visible.length === 0}
              onChange={(event) => toggleAll(event.target.checked)}
            />
            <span className="font-medium text-ink">
              {query.trim() ? "Select matching" : "Select all"}
            </span>
            <span className="ml-auto text-xs text-slate-500">
              {selectedCount} selected
            </span>
          </label>
          {visible.length === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-500">
              {catalogWithLinks.length === 0 ? "No inventory items yet." : "No matching products."}
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {visible.map((product) => {
                const checked = selected[product._id] != null;
                const name = product.itemName || "Item";
                return (
                  <li key={product._id} className="flex items-center gap-3 px-3 py-2">
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-brand"
                        checked={checked}
                        disabled={!canEdit}
                        onChange={(event) => toggleOne(product._id, event.target.checked)}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-ink">{name}</span>
                        {product.itemRef ? (
                          <span className="block truncate text-xs text-slate-500">{product.itemRef}</span>
                        ) : null}
                      </span>
                    </label>
                    {checked ? (
                      <span className="flex shrink-0 items-center gap-2">
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          aria-label={`Quantity per carton for ${name}`}
                          disabled={!canEdit}
                          value={selected[product._id]}
                          onChange={(event) =>
                            setSelected((current) => ({
                              ...current,
                              [product._id]: event.target.value,
                            }))
                          }
                          className="w-20 rounded-lg border border-line bg-white px-2 py-1.5 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                        />
                        <span className="text-xs text-slate-500">per carton</span>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
