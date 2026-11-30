"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { useAuth } from "@/components/AuthProvider";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from "@/components/ui";
import { getCompanies } from "@/lib/api";
import { formatRmDate, formatRmQty } from "@/lib/rm-usage";
import { canRmStockIn, canRmStockOut, canViewRmStore } from "@/lib/shmp-permissions";
import { resolveSalesCompanyByKey } from "@/lib/sales-selected-company";
import {
  shmpPackStock,
  shmpPackStockLedger,
  shmpPackStockMove,
  type PackStockCounts,
  type PackStockLedger,
  type PackStockLedgerEntry,
  type PackStockProduct,
} from "@/lib/shmp-api";
import { RmSectionNav } from "../section-nav";

type Bucket = keyof PackStockCounts;

const BUCKETS: { id: Bucket; label: string }[] = [
  { id: "labels", label: "Labels" },
  { id: "cartons", label: "Cartons" },
  { id: "boxes", label: "Boxes" },
];

function todayInput() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function productLabel(product: Pick<PackStockProduct, "itemName" | "itemRef">) {
  return product.itemName || product.itemRef || "Product";
}

function personName(value: PackStockLedgerEntry["createdBy"]) {
  if (!value || typeof value === "string") return "";
  return value.name || "";
}

function orderInvoice(value: PackStockLedgerEntry["order"]) {
  if (!value || typeof value === "string") return "";
  return value.tempOrderInvoiceNo || "";
}

function shareLabel(part: number, total: number) {
  if (!(total > 0)) return "0%";
  const share = Math.round((part / total) * 1000) / 10;
  return `${share}%`;
}

function movementLabel(entry: PackStockLedgerEntry) {
  if (entry.source === "label-check") return "Stock out · label check";
  return entry.direction === "out" ? "Stock out" : "Stock in";
}

export default function RmMastersPage() {
  const { user, loading: authLoading } = useAuth();
  const canView = canViewRmStore(user);
  const canStockIn = canRmStockIn(user);
  const canStockOut = canRmStockOut(user);
  const canMove = canStockIn || canStockOut;
  const [companyId, setCompanyId] = useState("");
  const [products, setProducts] = useState<PackStockProduct[]>([]);
  const [totals, setTotals] = useState<PackStockCounts>({
    labels: 0,
    cartons: 0,
    boxes: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [split, setSplit] = useState<Bucket | null>(null);
  const [ledgerId, setLedgerId] = useState("");
  const [ledger, setLedger] = useState<PackStockLedger | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState<string | null>(null);
  const [movement, setMovement] = useState<{
    direction: "in" | "out";
    productId: string;
  } | null>(null);

  async function refresh(cid = companyId) {
    const next = await shmpPackStock(cid || undefined);
    setProducts(next.products);
    setTotals(next.totals);
  }

  async function loadLedger(productId: string) {
    setLedgerLoading(true);
    setLedgerError(null);
    try {
      const next = await shmpPackStockLedger(productId);
      setLedger(next);
    } catch (err) {
      setLedger(null);
      setLedgerError(err instanceof Error ? err.message : "Could not load the ledger");
    } finally {
      setLedgerLoading(false);
    }
  }

  useEffect(() => {
    if (authLoading) return;
    if (user?.customAccess && !canView) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const companies = await getCompanies().catch(() => []);
        const id = resolveSalesCompanyByKey("shmp", companies)?.id || "";
        if (cancelled) return;
        setCompanyId(id);
        await refresh(id);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load stock");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Company is resolved inside this load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, canView, user?.customAccess]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter((product) => {
      const haystack = `${product.itemName || ""} ${product.itemRef || ""}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [products, query]);

  const ledgerProduct = products.find((product) => product._id === ledgerId) || null;

  function openLedger(productId: string) {
    setLedgerId(productId);
    setLedger(null);
    void loadLedger(productId);
  }

  if (authLoading || loading) return <LoadingState label="Loading stock…" />;
  if (user?.customAccess && !canView) {
    return (
      <div className="space-y-6">
        <RmSectionNav />
        <EmptyState
          title="RM store is hidden"
          description="This account does not have permission to view RM store data."
        />
      </div>
    );
  }
  if (error && products.length === 0) {
    return (
      <div className="space-y-6">
        <RmSectionNav />
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <RmSectionNav />
      <PageHeader
        title="Masters"
        subtitle="On-hand labels, cartons, and boxes for every inventory product. A label check deducts the approved cartons, and labels and boxes at that product’s packing count per carton."
        actions={
          canStockIn ? (
            <PrimaryButton
              type="button"
              onClick={() => setMovement({ direction: "in", productId: "" })}
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                Add stock
              </span>
            </PrimaryButton>
          ) : null
        }
      />

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {BUCKETS.map((bucket) => (
          <button
            key={bucket.id}
            type="button"
            onClick={() => setSplit(bucket.id)}
            className="rounded-xl border border-line bg-white px-4 py-4 text-left transition hover:border-brand"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {bucket.label}
            </p>
            <p className="mt-1 text-2xl font-semibold text-ink">
              {formatRmQty(totals[bucket.id])}
            </p>
            <p className="mt-1 text-xs text-slate-500">View split by product</p>
          </button>
        ))}
      </div>

      <label className="block max-w-md">
        <span className="sr-only">Search inventory</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search inventory"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
        />
      </label>

      {filtered.length === 0 ? (
        <EmptyState
          title={products.length === 0 ? "No inventory yet" : "No matching products"}
          description={
            products.length === 0
              ? "Inventory products will show here so you can stock labels, cartons, and boxes."
              : "Try a different name or item code."
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Product</th>
                <th className="px-4 py-2 font-medium">Labels</th>
                <th className="px-4 py-2 font-medium">Cartons</th>
                <th className="px-4 py-2 font-medium">Boxes</th>
                {canMove ? <th className="px-4 py-2 font-medium">Stock</th> : null}
              </tr>
            </thead>
            <tbody>
              {filtered.map((product) => (
                <tr key={product._id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openLedger(product._id)}
                      className="text-left font-medium text-ink hover:underline"
                    >
                      {productLabel(product)}
                    </button>
                    <p className="text-xs text-slate-500">
                      {[product.itemRef, packingNote(product)].filter(Boolean).join(" · ")}
                    </p>
                  </td>
                  <td className="px-4 py-3">{formatRmQty(product.labels)}</td>
                  <td className="px-4 py-3">{formatRmQty(product.cartons)}</td>
                  <td className="px-4 py-3">{formatRmQty(product.boxes)}</td>
                  {canMove ? (
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {canStockIn ? (
                          <button
                            type="button"
                            aria-label={`Add stock for ${productLabel(product)}`}
                            onClick={() =>
                              setMovement({ direction: "in", productId: product._id })
                            }
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-[#f7f5f0]"
                          >
                            <Plus className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        ) : null}
                        {canStockOut ? (
                          <SecondaryButton
                            type="button"
                            className="min-h-8 px-3 py-1"
                            onClick={() =>
                              setMovement({ direction: "out", productId: product._id })
                            }
                          >
                            Stock out
                          </SecondaryButton>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {split ? (
        <SplitDialog
          bucket={split}
          totals={totals}
          products={products}
          onOpenProduct={(productId) => {
            setSplit(null);
            openLedger(productId);
          }}
          onClose={() => setSplit(null)}
        />
      ) : null}

      {ledgerId ? (
        <LedgerDialog
          product={ledgerProduct}
          ledger={ledger}
          loading={ledgerLoading}
          error={ledgerError}
          canStockIn={canStockIn}
          canStockOut={canStockOut}
          onClose={() => {
            setLedgerId("");
            setLedger(null);
            setLedgerError(null);
          }}
          onAdd={() => setMovement({ direction: "in", productId: ledgerId })}
          onOut={() => setMovement({ direction: "out", productId: ledgerId })}
        />
      ) : null}

      {movement &&
      ((movement.direction === "in" && canStockIn) ||
        (movement.direction === "out" && canStockOut)) ? (
        <MovementDialog
          direction={movement.direction}
          products={products}
          productId={movement.productId}
          onClose={() => setMovement(null)}
          onSave={async (input) => {
            await shmpPackStockMove({
              companyId: companyId || undefined,
              productId: input.productId,
              direction: movement.direction,
              labels: input.labels,
              cartons: input.cartons,
              boxes: input.boxes,
              remarks: input.remarks,
              receiptDate: input.receiptDate,
            });
            await refresh();
            if (ledgerId === input.productId) await loadLedger(input.productId);
            setMovement(null);
            setNotice(
              movement.direction === "in" ? "Stock added." : "Stock taken out.",
            );
            setError(null);
          }}
        />
      ) : null}
    </div>
  );
}

function packingNote(product: PackStockProduct) {
  const parts: string[] = [];
  if ((product.packingLabels || 0) > 0) {
    parts.push(`${formatRmQty(product.packingLabels || 0)} labels/ctn`);
  }
  if ((product.packingInners || 0) > 0) {
    parts.push(`${formatRmQty(product.packingInners || 0)} boxes/ctn`);
  }
  return parts.join(", ");
}

function SplitDialog({
  bucket,
  totals,
  products,
  onOpenProduct,
  onClose,
}: {
  bucket: Bucket;
  totals: PackStockCounts;
  products: PackStockProduct[];
  onOpenProduct: (productId: string) => void;
  onClose: () => void;
}) {
  const label = BUCKETS.find((item) => item.id === bucket)?.label || "Stock";
  const rows = products
    .filter((product) => product[bucket] > 0)
    .sort((a, b) => b[bucket] - a[bucket]);
  const total = totals[bucket];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-lg">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">{label}</h2>
            <p className="text-sm text-slate-500">
              {formatRmQty(total)} on hand, split by product
            </p>
          </div>
          <SecondaryButton type="button" onClick={onClose}>
            Close
          </SecondaryButton>
        </div>
        <div className="overflow-y-auto px-5 py-3">
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No {label.toLowerCase()} in stock.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 font-medium">Product</th>
                  <th className="py-2 font-medium">Quantity</th>
                  <th className="py-2 font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((product) => (
                  <tr key={product._id} className="border-t border-line">
                    <td className="py-2 pr-3">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product._id)}
                        className="text-left font-medium text-ink hover:underline"
                      >
                        {productLabel(product)}
                      </button>
                      {product.itemRef ? (
                        <p className="text-xs text-slate-500">{product.itemRef}</p>
                      ) : null}
                    </td>
                    <td className="py-2 pr-3">{formatRmQty(product[bucket])}</td>
                    <td className="py-2">{shareLabel(product[bucket], total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function LedgerDialog({
  product,
  ledger,
  loading,
  error,
  canStockIn,
  canStockOut,
  onClose,
  onAdd,
  onOut,
}: {
  product: PackStockProduct | null;
  ledger: PackStockLedger | null;
  loading: boolean;
  error: string | null;
  canStockIn: boolean;
  canStockOut: boolean;
  onClose: () => void;
  onAdd: () => void;
  onOut: () => void;
}) {
  const name = product ? productLabel(product) : "Product";
  const balance = ledger?.balance;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">{name}</h2>
            <p className="text-sm text-slate-500">
              {product?.itemRef ? `${product.itemRef} · ` : ""}
              Stock in and stock out
            </p>
            {balance ? (
              <p className="mt-1 text-sm text-ink">
                On hand: {formatRmQty(balance.labels)} labels · {formatRmQty(balance.cartons)}{" "}
                cartons · {formatRmQty(balance.boxes)} boxes
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {canStockIn ? (
              <PrimaryButton type="button" onClick={onAdd}>
                Add stock
              </PrimaryButton>
            ) : null}
            {canStockOut ? (
              <SecondaryButton type="button" onClick={onOut}>
                Stock out
              </SecondaryButton>
            ) : null}
            <SecondaryButton type="button" onClick={onClose}>
              Close
            </SecondaryButton>
          </div>
        </div>
        <div className="overflow-y-auto px-5 py-3">
          {loading ? <LoadingState label="Loading ledger…" /> : null}
          {error ? <p className="py-6 text-sm text-red-700">{error}</p> : null}
          {!loading && !error && ledger && ledger.entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No stock movements yet.</p>
          ) : null}
          {!loading && ledger && ledger.entries.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Movement</th>
                    <th className="py-2 pr-3 font-medium">Labels</th>
                    <th className="py-2 pr-3 font-medium">Cartons</th>
                    <th className="py-2 pr-3 font-medium">Boxes</th>
                    <th className="py-2 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.entries.map((entry) => {
                    const invoice = orderInvoice(entry.order);
                    const who = personName(entry.createdBy);
                    const note = [entry.remarks, invoice ? `Order ${invoice}` : "", who]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <tr key={entry._id} className="border-t border-line">
                        <td className="py-2 pr-3 whitespace-nowrap">
                          {formatRmDate(entry.receiptDate || entry.createdAt)}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">{movementLabel(entry)}</td>
                        <td className="py-2 pr-3">{formatRmQty(entry.labels || 0)}</td>
                        <td className="py-2 pr-3">{formatRmQty(entry.cartons || 0)}</td>
                        <td className="py-2 pr-3">{formatRmQty(entry.boxes || 0)}</td>
                        <td className="py-2 text-slate-600">{note || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function MovementDialog({
  direction,
  products,
  productId,
  onClose,
  onSave,
}: {
  direction: "in" | "out";
  products: PackStockProduct[];
  productId: string;
  onClose: () => void;
  onSave: (input: {
    productId: string;
    labels: number;
    cartons: number;
    boxes: number;
    remarks: string;
    receiptDate: string;
  }) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState(productId);
  const [labels, setLabels] = useState("");
  const [cartons, setCartons] = useState("");
  const [boxes, setBoxes] = useState("");
  const [remarks, setRemarks] = useState("");
  const [receiptDate, setReceiptDate] = useState(todayInput());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const locked = Boolean(productId);
  const selected = products.find((product) => product._id === (locked ? productId : selectedId));
  const options = products.map((product) => ({
    id: product._id,
    label: productLabel(product),
    searchText: `${product.itemName || ""} ${product.itemRef || ""}`,
  }));

  function count(value: string) {
    if (value.trim() === "") return 0;
    const number = Number(value);
    return Number.isFinite(number) ? number : Number.NaN;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const id = locked ? productId : selectedId;
    const nextLabels = count(labels);
    const nextCartons = count(cartons);
    const nextBoxes = count(boxes);
    if (!id) {
      setError("Choose an inventory product.");
      return;
    }
    if (
      !Number.isFinite(nextLabels) ||
      !Number.isFinite(nextCartons) ||
      !Number.isFinite(nextBoxes) ||
      nextLabels < 0 ||
      nextCartons < 0 ||
      nextBoxes < 0
    ) {
      setError("Enter valid quantities.");
      return;
    }
    if (!(nextLabels > 0 || nextCartons > 0 || nextBoxes > 0)) {
      setError("Enter a quantity for labels, cartons, or boxes.");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        productId: id,
        labels: nextLabels,
        cartons: nextCartons,
        boxes: nextBoxes,
        remarks: remarks.trim(),
        receiptDate,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save stock");
      setSaving(false);
    }
  }

  const title = direction === "in" ? "Add stock" : "Stock out";

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-lg"
      >
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {locked && selected ? (
          <p className="text-sm text-slate-600">
            {productLabel(selected)}
            {selected.itemRef ? ` · ${selected.itemRef}` : ""}
          </p>
        ) : (
          <SearchableSelect
            label="Inventory"
            value={selectedId}
            options={options}
            onChange={setSelectedId}
            placeholder="Search inventory"
          />
        )}
        <TextField
          label="Labels"
          type="number"
          min={0}
          step="any"
          value={labels}
          onChange={(event) => setLabels(event.target.value)}
        />
        <TextField
          label="Cartons"
          type="number"
          min={0}
          step="any"
          value={cartons}
          onChange={(event) => setCartons(event.target.value)}
        />
        <TextField
          label="Boxes"
          type="number"
          min={0}
          step="any"
          value={boxes}
          onChange={(event) => setBoxes(event.target.value)}
        />
        <TextField
          label="Note"
          optional
          value={remarks}
          onChange={(event) => setRemarks(event.target.value)}
        />
        <TextField
          label="Date"
          type="date"
          required
          value={receiptDate}
          onChange={(event) => setReceiptDate(event.target.value)}
        />
        {direction === "out" && selected ? (
          <p className="text-xs text-slate-500">
            On hand: {formatRmQty(selected.labels)} labels · {formatRmQty(selected.cartons)}{" "}
            cartons · {formatRmQty(selected.boxes)} boxes
          </p>
        ) : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <SecondaryButton type="button" onClick={onClose} disabled={saving}>
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Saving…" : title}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}
