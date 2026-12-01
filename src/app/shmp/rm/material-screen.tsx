"use client";

import { FormEvent, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { DynamicOptionField } from "@/components/DynamicOptionField";
import { ProductArtworkField, ProductArtworkGallery } from "@/components/ProductArtwork";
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
import { MAX_ARTWORK_MB } from "@/lib/product-artwork";
import {
  draftFromPackagingItem,
  EMPTY_PACKAGING_DRAFT,
  PACKAGING_KIND_META,
  packagingSpecSummary,
  validatePackagingDraft,
  type PackagingDraft,
  type PackagingKind,
} from "@/lib/packaging";
import { formatRmDate, formatRmQty } from "@/lib/rm-usage";
import { canRmStockIn, canRmStockOut, canViewRmStore } from "@/lib/shmp-permissions";
import { resolveSalesCompanyByKey } from "@/lib/sales-selected-company";
import {
  deletePackagingArtwork,
  shmpAddPackagingOption,
  shmpCreatePackagingItem,
  shmpDeletePackagingItem,
  shmpPackagingAdjust,
  shmpPackagingItem,
  shmpPackagingItems,
  shmpPackagingOptions,
  shmpPackagingPurchase,
  shmpUpdatePackagingItem,
  uploadPackagingArtwork,
  type PackagingDetail,
  type PackagingItemRecord,
} from "@/lib/shmp-api";
import { PackagingInventoryUsage } from "./inventory-usage";
import { RmSectionNav } from "./section-nav";

const FIELDS: Record<PackagingKind, string[]> = {
  carton: ["ply", "supplier"],
  label: ["paperType", "gsm", "supplier"],
  box: ["boxType", "boxSize", "gsm", "bladeType", "supplier"],
};

function todayInput() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function money(value?: number | null) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("en-AE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 3,
  }).format(Number(value));
}

export function MaterialScreen({ kind }: { kind: PackagingKind }) {
  const meta = PACKAGING_KIND_META[kind];
  const { user, loading: authLoading } = useAuth();
  const canView = canViewRmStore(user);
  const canEdit = canRmStockIn(user);
  const canAdjust = canRmStockOut(user);
  const [companyId, setCompanyId] = useState("");
  const [items, setItems] = useState<PackagingItemRecord[]>([]);
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<PackagingDraft>(EMPTY_PACKAGING_DRAFT);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<PackagingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [scrollDetail, setScrollDetail] = useState(false);
  const detailRef = useRef<HTMLElement>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => {
      const purchase = item.latestPurchase;
      const haystack = [
        item.name,
        item.itemNumber,
        packagingSpecSummary(item),
        purchase?.supplierName || "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [items, query]);

  async function loadOptions(cid: string) {
    const lists = await Promise.all(
      FIELDS[kind].map(async (field) => {
        const rows = await shmpPackagingOptions(cid, field);
        return [field, rows.map((row) => row.value)] as const;
      }),
    );
    setOptions(Object.fromEntries(lists));
  }

  async function refresh(cid = companyId) {
    const next = await shmpPackagingItems(cid, kind);
    setItems(next);
    return next;
  }

  async function openDetail(id: string, mode: "view" | "edit" = "view") {
    setSelectedId(id);
    setEditing(mode === "edit");
    setScrollDetail(true);
    setDetailLoading(true);
    try {
      const next = await shmpPackagingItem(id);
      setDetail(next);
      setDraft(draftFromPackagingItem(next.item));
      setEditing(mode === "edit");
      setError(null);
    } catch (err) {
      setDetail(null);
      setScrollDetail(false);
      setError(err instanceof Error ? err.message : "Could not load this record");
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (!scrollDetail || detailLoading || !detail || detail.item._id !== selectedId) return;
    detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollDetail(false);
  }, [detail, detailLoading, scrollDetail, selectedId]);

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
        if (!id) throw new Error("SHMP company was not found");
        setCompanyId(id);
        await Promise.all([refresh(id), loadOptions(id)]);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load records");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Kind is fixed for this screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, canView, user?.customAccess, kind]);

  async function createOption(field: string, value: string) {
    const saved = await shmpAddPackagingOption({ companyId, field, value });
    setOptions((current) => {
      const list = current[field] || [];
      if (list.some((row) => row.toLowerCase() === saved.value.toLowerCase())) return current;
      return {
        ...current,
        [field]: [...list, saved.value].sort((a, b) => a.localeCompare(b)),
      };
    });
    return saved.value;
  }

  function setField(key: keyof PackagingDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    const parsed = validatePackagingDraft(kind, draft, "create");
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const created = await shmpCreatePackagingItem({ ...parsed.body, companyId });
      const notes: string[] = [];
      for (const file of files) {
        try {
          await uploadPackagingArtwork(created.item._id, file);
        } catch (err) {
          notes.push(err instanceof Error ? err.message : "Artwork upload failed");
        }
      }
      await refresh();
      await openDetail(created.item._id);
      setCreating(false);
      setFiles([]);
      setNotice(
        notes.length
          ? `${meta.singular} saved. ${notes.join(" ")}`
          : `${meta.singular} ${created.item.itemNumber} saved.`,
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this record");
    } finally {
      setSaving(false);
    }
  }

  async function onEdit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    const parsed = validatePackagingDraft(kind, draft, "edit");
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    try {
      const next = await shmpUpdatePackagingItem(detail.item._id, parsed.body);
      setDetail(next);
      setEditing(false);
      await refresh();
      setNotice(`${meta.singular} updated.`);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update this record");
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(item: { _id: string; itemNumber?: string; name?: string }) {
    const label = [item.itemNumber, item.name].filter(Boolean).join(" ") || meta.noun;
    if (!window.confirm(`Delete ${label}? This also removes its purchases and stock adjustments.`)) {
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await shmpDeletePackagingItem(item._id);
      if (selectedId === item._id) {
        setDetail(null);
        setSelectedId("");
        setEditing(false);
      }
      await refresh();
      setNotice(`${meta.singular} deleted.`);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete this record");
    } finally {
      setSaving(false);
    }
  }

  if (authLoading || loading) return <LoadingState label={`Loading ${meta.title.toLowerCase()}…`} />;
  if (user?.customAccess && !canView) {
    return (
      <div className="space-y-6">
        <RmSectionNav />
        <EmptyState title="RM store is hidden" description="This account cannot view packaging records." />
      </div>
    );
  }
  if (error && items.length === 0 && !creating) {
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
        title={meta.title}
        subtitle={`Each ${meta.noun} has its own item number, specifications, artwork, and purchase history. On-hand stock comes from purchases, and a label check deducts the quantity mapped on the inventory item.`}
        actions={
          canEdit ? (
            <PrimaryButton
              type="button"
              onClick={() => {
                setCreating((open) => !open);
                setDraft({ ...EMPTY_PACKAGING_DRAFT, purchaseDate: todayInput() });
                setFiles([]);
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                New {meta.noun}
              </span>
            </PrimaryButton>
          ) : null
        }
      />

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
      ) : null}
      {notice ? (
        <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</p>
      ) : null}

      {creating ? (
        <form onSubmit={onCreate} className="space-y-4 rounded-xl border border-line bg-white p-4">
          <h2 className="text-sm font-semibold text-ink">New {meta.noun}</h2>
          <SpecFields
            kind={kind}
            draft={draft}
            options={options}
            onChange={setField}
            onCreate={createOption}
          />
          <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <DynamicOptionField
              label="Supplier name"
              optional
              value={draft.supplierName}
              options={options.supplier || []}
              onChange={(value) => setField("supplierName", value)}
              onCreate={(value) => createOption("supplier", value)}
            />
            <TextField
              label="Purchase price"
              optional
              type="number"
              min={0}
              step="0.001"
              value={draft.purchasePrice}
              onChange={(event) => setField("purchasePrice", event.target.value)}
            />
            <TextField
              label="Quantity purchased"
              optional
              type="number"
              min={0}
              step="0.01"
              value={draft.quantityPurchased}
              onChange={(event) => setField("quantityPurchased", event.target.value)}
            />
            <TextField
              label="Purchase date"
              optional
              type="date"
              value={draft.purchaseDate}
              onChange={(event) => setField("purchaseDate", event.target.value)}
            />
          </div>
          <ProductArtworkField
            recordName={meta.noun}
            emptyStyle="panel"
            description={`PDF, AI, EPS, ZIP, JPEG, PNG, or WebP, up to ${MAX_ARTWORK_MB} MB each. Files upload when you save this ${meta.noun}.`}
            onPendingFiles={setFiles}
          />
          <div className="flex gap-2">
            <PrimaryButton type="submit" disabled={saving}>
              {saving ? "Saving…" : `Save ${meta.noun}`}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={() => setCreating(false)}>
              Cancel
            </SecondaryButton>
          </div>
        </form>
      ) : null}

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Search ${meta.title.toLowerCase()}`}
        className="w-full max-w-md rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
      />

      {filtered.length === 0 ? (
        <EmptyState
          title={items.length === 0 ? `No ${meta.title.toLowerCase()} yet` : "No matching records"}
          description={
            items.length === 0
              ? `Create a ${meta.noun} to give it an item number, specifications, and stock.`
              : "Try a different name, item number, or supplier."
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">Item number</th>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Specification</th>
                <th className="px-4 py-2 font-medium">On hand</th>
                <th className="px-4 py-2 font-medium">Latest purchase</th>
                <th className="px-4 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr
                  key={item._id}
                  className={`cursor-pointer border-t border-line ${
                    item._id === selectedId ? "bg-[#f7f5f0]" : "hover:bg-[#fbfaf7]"
                  }`}
                  onClick={() => void openDetail(item._id, "view")}
                >
                  <td className="px-4 py-3 font-medium text-ink">{item.itemNumber}</td>
                  <td className="px-4 py-3">{item.name}</td>
                  <td className="px-4 py-3 text-slate-600">{packagingSpecSummary(item)}</td>
                  <td className="px-4 py-3">{formatRmQty(Number(item.balance) || 0)}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.latestPurchase
                      ? `${money(item.latestPurchase.purchasePrice)} · ${item.latestPurchase.supplierName}`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-nowrap gap-2 whitespace-nowrap">
                      <SecondaryButton
                        type="button"
                        className="min-h-8 px-3 py-1"
                        onClick={(event) => {
                          event.stopPropagation();
                          void openDetail(item._id, "view");
                        }}
                      >
                        View
                      </SecondaryButton>
                      {canEdit ? (
                        <>
                          <SecondaryButton
                            type="button"
                            className="min-h-8 px-3 py-1"
                            onClick={(event) => {
                              event.stopPropagation();
                              void openDetail(item._id, "edit");
                            }}
                          >
                            Edit
                          </SecondaryButton>
                          <SecondaryButton
                            type="button"
                            className="min-h-8 border-red-200 px-3 py-1 text-red-700"
                            disabled={saving}
                            onClick={(event) => {
                              event.stopPropagation();
                              void removeItem(item);
                            }}
                          >
                            Delete
                          </SecondaryButton>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detailLoading ? <LoadingState label="Loading record…" /> : null}
      {detail && detail.item._id === selectedId ? (
        <DetailPanel
          panelRef={detailRef}
          kind={kind}
          companyId={companyId}
          detail={detail}
          canEdit={canEdit}
          canAdjust={canAdjust}
          editing={editing}
          saving={saving}
          draft={draft}
          options={options}
          onEditToggle={() => {
            setDraft(draftFromPackagingItem(detail.item));
            setEditing((open) => !open);
          }}
          onField={setField}
          onCreateOption={createOption}
          onSubmitEdit={onEdit}
          onDelete={() => void removeItem(detail.item)}
          onChanged={async (next) => {
            setDetail(next);
            await refresh();
          }}
          onError={setError}
        />
      ) : null}
    </div>
  );
}

function SpecFields({
  kind,
  draft,
  options,
  onChange,
  onCreate,
}: {
  kind: PackagingKind;
  draft: PackagingDraft;
  options: Record<string, string[]>;
  onChange: (key: keyof PackagingDraft, value: string) => void;
  onCreate: (field: string, value: string) => Promise<string>;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <TextField label="Name" required value={draft.name} onChange={(event) => onChange("name", event.target.value)} />
      {kind === "carton" ? (
        <>
          <TextField label="Length (mm)" required type="number" min={0} step="0.01" value={draft.lengthMm} onChange={(event) => onChange("lengthMm", event.target.value)} />
          <TextField label="Breadth (mm)" required type="number" min={0} step="0.01" value={draft.breadthMm} onChange={(event) => onChange("breadthMm", event.target.value)} />
          <TextField label="Height (mm)" required type="number" min={0} step="0.01" value={draft.heightMm} onChange={(event) => onChange("heightMm", event.target.value)} />
          <TextField label="Price" required type="number" min={0} step="0.001" value={draft.sellingPrice} onChange={(event) => onChange("sellingPrice", event.target.value)} />
          <DynamicOptionField label="Ply" required value={draft.ply} options={options.ply || []} onChange={(value) => onChange("ply", value)} onCreate={(value) => onCreate("ply", value)} />
        </>
      ) : null}
      {kind === "label" ? (
        <>
          <DynamicOptionField label="Paper type" required value={draft.paperType} options={options.paperType || []} onChange={(value) => onChange("paperType", value)} onCreate={(value) => onCreate("paperType", value)} />
          <DynamicOptionField label="GSM" required value={draft.gsm} options={options.gsm || []} onChange={(value) => onChange("gsm", value)} onCreate={(value) => onCreate("gsm", value)} />
          <TextField label="Length (mm)" required type="number" min={0} step="0.01" value={draft.lengthMm} onChange={(event) => onChange("lengthMm", event.target.value)} />
          <TextField label="Breadth (mm)" required type="number" min={0} step="0.01" value={draft.breadthMm} onChange={(event) => onChange("breadthMm", event.target.value)} />
        </>
      ) : null}
      {kind === "box" ? (
        <>
          <DynamicOptionField label="Type" required value={draft.boxType} options={options.boxType || []} onChange={(value) => onChange("boxType", value)} onCreate={(value) => onCreate("boxType", value)} />
          <DynamicOptionField label="Size" required value={draft.boxSize} options={options.boxSize || []} onChange={(value) => onChange("boxSize", value)} onCreate={(value) => onCreate("boxSize", value)} />
          <DynamicOptionField label="GSM" required value={draft.gsm} options={options.gsm || []} onChange={(value) => onChange("gsm", value)} onCreate={(value) => onCreate("gsm", value)} />
          <DynamicOptionField label="Blade type" required value={draft.bladeType} options={options.bladeType || []} onChange={(value) => onChange("bladeType", value)} onCreate={(value) => onCreate("bladeType", value)} />
        </>
      ) : null}
    </div>
  );
}

function DetailPanel({
  panelRef,
  kind,
  companyId,
  detail,
  canEdit,
  canAdjust,
  editing,
  saving,
  draft,
  options,
  onEditToggle,
  onField,
  onCreateOption,
  onSubmitEdit,
  onDelete,
  onChanged,
  onError,
}: {
  panelRef: RefObject<HTMLElement | null>;
  kind: PackagingKind;
  companyId: string;
  detail: PackagingDetail;
  canEdit: boolean;
  canAdjust: boolean;
  editing: boolean;
  saving: boolean;
  draft: PackagingDraft;
  options: Record<string, string[]>;
  onEditToggle: () => void;
  onField: (key: keyof PackagingDraft, value: string) => void;
  onCreateOption: (field: string, value: string) => Promise<string>;
  onSubmitEdit: (event: FormEvent) => void;
  onDelete: () => void;
  onChanged: (detail: PackagingDetail) => Promise<void>;
  onError: (message: string) => void;
}) {
  const meta = PACKAGING_KIND_META[kind];
  const item = detail.item;
  const [purchase, setPurchase] = useState({
    supplierName: "",
    purchasePrice: "",
    quantity: "",
    purchaseDate: todayInput(),
  });
  const [adjustment, setAdjustment] = useState({ quantity: "", remarks: "", receiptDate: todayInput() });
  const [busy, setBusy] = useState(false);

  async function addPurchase(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const next = await shmpPackagingPurchase(item._id, {
        supplierName: purchase.supplierName,
        purchasePrice: Number(purchase.purchasePrice),
        quantity: Number(purchase.quantity),
        purchaseDate: purchase.purchaseDate,
      });
      setPurchase({ supplierName: "", purchasePrice: "", quantity: "", purchaseDate: todayInput() });
      await onChanged(next);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save the purchase");
    } finally {
      setBusy(false);
    }
  }

  async function stockOut(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const next = await shmpPackagingAdjust(item._id, {
        quantity: Number(adjustment.quantity),
        remarks: adjustment.remarks,
        receiptDate: adjustment.receiptDate,
      });
      setAdjustment({ quantity: "", remarks: "", receiptDate: todayInput() });
      await onChanged(next);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not remove stock");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section ref={panelRef} className="space-y-4 rounded-xl border border-line bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">{item.itemNumber}</p>
          <h2 className="text-lg font-semibold text-ink">{item.name}</h2>
          <p className="mt-1 text-sm text-slate-600">{packagingSpecSummary(item)}</p>
          <p className="mt-1 text-sm text-slate-600">On hand: {formatRmQty(detail.balance)}</p>
          {kind === "carton" ? (
            <p className="text-sm text-slate-600">Price: {money(item.sellingPrice)}</p>
          ) : null}
        </div>
        {canEdit ? (
          <div className="flex gap-2">
            <SecondaryButton type="button" onClick={onEditToggle}>
              {editing ? "Close edit" : "Edit specifications"}
            </SecondaryButton>
            <SecondaryButton type="button" disabled={saving || busy} onClick={onDelete}>
              Delete
            </SecondaryButton>
          </div>
        ) : null}
      </div>

      {editing ? (
        <form onSubmit={onSubmitEdit} className="space-y-3 border-t border-line pt-4">
          <SpecFields kind={kind} draft={draft} options={options} onChange={onField} onCreate={onCreateOption} />
          <PrimaryButton type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save specifications"}
          </PrimaryButton>
        </form>
      ) : null}

      <div className="border-t border-line pt-4">
        {canEdit ? (
          <ProductArtworkField
            artwork={item.artwork}
            recordName={meta.noun}
            emptyStyle="panel"
            description={`PDF, AI, EPS, ZIP, JPEG, PNG, or WebP, up to ${MAX_ARTWORK_MB} MB each.`}
            uploadFile={async (file) => (await uploadPackagingArtwork(item._id, file)).artwork}
            removeFile={async (index) => (await deletePackagingArtwork(item._id, index)).artwork}
            onChange={(next) => {
              void onChanged({ ...detail, item: { ...item, artwork: next } });
            }}
          />
        ) : (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">Artwork</h3>
            <ProductArtworkGallery artwork={item.artwork} emptyText="No artwork attached." />
          </div>
        )}
      </div>

      <div className="border-t border-line pt-4">
        <h3 className="text-sm font-semibold text-ink">Purchase history</h3>
        {detail.purchases.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No purchases yet. A purchase adds this {meta.noun} to stock.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Date</th>
                  <th className="py-1 pr-3 font-medium">Supplier</th>
                  <th className="py-1 pr-3 font-medium">Price</th>
                  <th className="py-1 font-medium">Quantity</th>
                </tr>
              </thead>
              <tbody>
                {detail.purchases.map((row) => (
                  <tr key={row._id} className="border-t border-line">
                    <td className="py-2 pr-3">{formatRmDate(row.purchaseDate || row.createdAt) || "—"}</td>
                    <td className="py-2 pr-3">{row.supplierName}</td>
                    <td className="py-2 pr-3">{money(row.purchasePrice)}</td>
                    <td className="py-2">{formatRmQty(row.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {canEdit ? (
          <form onSubmit={addPurchase} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <DynamicOptionField
              label="Supplier"
              required
              value={purchase.supplierName}
              options={options.supplier || []}
              onChange={(value) => setPurchase((current) => ({ ...current, supplierName: value }))}
              onCreate={(value) => onCreateOption("supplier", value)}
            />
            <TextField label="Purchase price" required type="number" min={0} step="0.001" value={purchase.purchasePrice} onChange={(event) => setPurchase((current) => ({ ...current, purchasePrice: event.target.value }))} />
            <TextField label="Quantity" required type="number" min={0} step="0.01" value={purchase.quantity} onChange={(event) => setPurchase((current) => ({ ...current, quantity: event.target.value }))} />
            <TextField label="Date" required type="date" value={purchase.purchaseDate} onChange={(event) => setPurchase((current) => ({ ...current, purchaseDate: event.target.value }))} />
            <div className="flex items-end">
              <PrimaryButton type="submit" disabled={busy}>Add purchase</PrimaryButton>
            </div>
          </form>
        ) : null}
      </div>

      {canAdjust ? (
        <form onSubmit={stockOut} className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <TextField label="Stock out quantity" required type="number" min={0} step="0.01" value={adjustment.quantity} onChange={(event) => setAdjustment((current) => ({ ...current, quantity: event.target.value }))} />
          <TextField label="Date" required type="date" value={adjustment.receiptDate} onChange={(event) => setAdjustment((current) => ({ ...current, receiptDate: event.target.value }))} />
          <TextField label="Remarks" optional value={adjustment.remarks} onChange={(event) => setAdjustment((current) => ({ ...current, remarks: event.target.value }))} />
          <div className="flex items-end">
            <SecondaryButton type="submit" disabled={busy}>Remove stock</SecondaryButton>
          </div>
        </form>
      ) : null}

      <PackagingInventoryUsage
        key={item._id}
        companyId={companyId}
        itemId={item._id}
        noun={meta.noun}
        usedBy={detail.usedBy}
        canEdit={canEdit}
        onSaved={onChanged}
        onError={onError}
      />
    </section>
  );
}
