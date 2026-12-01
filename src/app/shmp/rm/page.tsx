"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from "@/components/ui";
import { getCompanies } from "@/lib/api";
import {
  formatRmDate,
  formatRmDateTime,
  formatRmQty,
  usageLogMatches,
  usageLogOrder,
  usageOrderLabel,
  usageProductLabel,
  usageQuantityLabel,
} from "@/lib/rm-usage";
import { canViewRmStore } from "@/lib/shmp-permissions";
import { resolveSalesCompanyByKey } from "@/lib/sales-selected-company";
import { RmSectionNav } from "./section-nav";
import {
  shmpApproveRm,
  shmpPackagingUsage,
  shmpPackStockUsage,
  shmpRejectRm,
  shmpRmApprovals,
  type PackagingUsageEntry,
  type PackStockUsageEntry,
  type RmApproval,
} from "@/lib/shmp-api";

function personName(value: { name?: string } | string | null | undefined) {
  if (!value || typeof value === "string") return "";
  return value.name || "";
}

function orderInvoice(value: RmApproval["order"]) {
  if (!value) return "";
  if (typeof value === "string") return "Linked order";
  return value.tempOrderInvoiceNo || "Linked order";
}

function packagingUsageRow(row: PackagingUsageEntry): PackStockUsageEntry {
  const item = row.item && typeof row.item === "object" ? row.item : null;
  return {
    _id: row._id,
    direction: "out",
    labels: 0,
    cartons: 0,
    boxes: 0,
    source: row.source,
    remarks: row.remarks,
    receiptDate: row.receiptDate,
    createdAt: row.createdAt,
    order: row.order,
    createdBy: row.createdBy,
    product: row.product,
    packaging: {
      name: item?.name || "",
      itemNumber: item?.itemNumber || "",
      kind: item?.kind,
      quantity: row.quantity,
    },
  };
}

function productName(
  value: { itemName?: string; itemRef?: string } | string | null | undefined,
) {
  if (!value || typeof value === "string") return "Item";
  return value.itemName || value.itemRef || "Item";
}

export default function ShmpRmPage() {
  const { user, loading: authLoading } = useAuth();
  const canView = canViewRmStore(user);
  const [companyId, setCompanyId] = useState("");
  const [usage, setUsage] = useState<PackStockUsageEntry[]>([]);
  const [approvals, setApprovals] = useState<RmApproval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    const matched = usage.filter((row) => usageLogMatches(row, query));
    return usageLogOrder(matched);
  }, [query, usage]);

  async function refresh(cid = companyId) {
    const [nextUsage, packagingUsage, nextApprovals] = await Promise.all([
      shmpPackStockUsage(cid || undefined),
      shmpPackagingUsage(cid || undefined),
      shmpRmApprovals("pending"),
    ]);
    setUsage([...packagingUsage.map(packagingUsageRow), ...nextUsage]);
    setApprovals(nextApprovals);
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
          setError(err instanceof Error ? err.message : "Could not load the RM store");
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

  async function decide(id: string, action: "approve" | "reject") {
    setBusyId(id);
    setNotice(null);
    try {
      if (action === "approve") await shmpApproveRm(id);
      else await shmpRejectRm(id, reasons[id] || "");
      await refresh();
      setNotice(
        action === "approve"
          ? "Stock deducted. The order is now in the usage log."
          : "Label check rejected. No stock was deducted.",
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the label check");
    } finally {
      setBusyId("");
    }
  }

  if (authLoading || loading) return <LoadingState label="Loading RM store…" />;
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
  if (error && !usage.length && !approvals.length) {
    return <ErrorState message={error} onRetry={() => window.location.reload()} />;
  }

  return (
    <div className="space-y-6">
      <RmSectionNav />
      <PageHeader
        title="RM Store"
        subtitle="Newest first. Each row is packaging that left stock when a label check was approved, or an earlier stock movement."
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

      <label className="block max-w-md">
        <span className="sr-only">Search usage</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search inventory or order"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
        />
      </label>

      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2 font-medium">When</th>
                <th className="px-4 py-2 font-medium">Inventory</th>
                <th className="px-4 py-2 font-medium">Used</th>
                <th className="px-4 py-2 font-medium">Order</th>
                <th className="px-4 py-2 font-medium">Recorded by</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const product =
                  row.product && typeof row.product === "object" ? row.product : null;
                const invoice = usageOrderLabel(row.order);
                const when = formatRmDateTime(row.receiptDate || row.createdAt);
                return (
                  <tr key={row._id} className="border-t border-line">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {when || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{usageProductLabel(row.product)}</p>
                      {product?.itemRef && product.itemName ? (
                        <p className="text-xs text-slate-500">{product.itemRef}</p>
                      ) : null}
                      {row.remarks ? (
                        <p className="text-xs text-slate-500">{row.remarks}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {usageQuantityLabel(row) || "—"}
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">
                      {invoice || "No order"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {personName(row.createdBy) || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          title={usage.length === 0 ? "No inventory has been used yet" : "No matching usage"}
          description={
            usage.length === 0
              ? "When a label check is approved, or stock is taken out, it shows here with the order."
              : "Try a different product name or order number."
          }
        />
      )}

      {approvals.length ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-ink">Waiting for a label checker</h2>
          <div className="space-y-3">
            {approvals.map((row) => {
              const requirement = row.requirement;
              const blockers = requirement?.blockers || [];
              return (
                <Card key={row._id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-ink">
                        {orderInvoice(row.order) || "Order"} · {productName(row.product)}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        {formatRmQty(Number(row.cartonQty) || 0)} cartons packed
                        {personName(row.requestedBy)
                          ? ` · requested by ${personName(row.requestedBy)}`
                          : ""}
                        {row.createdAt ? ` · ${formatRmDate(row.createdAt)}` : ""}
                      </p>
                      {(row.workers || []).length ? (
                        <p className="mt-1 text-sm text-slate-600">
                          {(row.workers || [])
                            .map((worker) => {
                              const name = personName(worker.employee) || "Worker";
                              return `${name} · ${formatRmQty(Number(worker.cartonQty) || 0)} cartons`;
                            })
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 text-sm text-slate-700">
                    {(requirement?.packaging || []).map((line) => (
                      <li key={`${row._id}-${line.itemId}`}>
                        {line.itemNumber} {line.name}: {formatRmQty(line.quantity)}
                        {line.balance == null
                          ? ""
                          : ` · ${formatRmQty(line.balance)} in stock`}
                      </li>
                    ))}
                    {(requirement?.lines || []).map((line) => (
                      <li key={`${row._id}-${line.materialId}`}>
                        {line.kind}: {line.name || line.code} · {formatRmQty(line.quantity)}
                        {line.balance == null
                          ? ""
                          : ` · ${formatRmQty(line.balance)} in stock`}
                      </li>
                    ))}
                    {!requirement?.lines.length && !requirement?.packaging?.length ? (
                      <li>No packaging is mapped to this item.</li>
                    ) : null}
                  </ul>
                  {blockers.length ? (
                    <ul className="mt-2 space-y-1 text-sm text-red-700">
                      {blockers.map((blocker) => (
                        <li key={blocker}>{blocker}</li>
                      ))}
                    </ul>
                  ) : null}
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="min-w-[14rem] flex-1 text-sm">
                      <span className="mb-1 block text-xs text-slate-500">
                        Reject reason
                      </span>
                      <input
                        className="w-full rounded-lg border border-line px-3 py-2 text-sm"
                        value={reasons[row._id] || ""}
                        onChange={(event) =>
                          setReasons((current) => ({
                            ...current,
                            [row._id]: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <SecondaryButton
                      type="button"
                      disabled={busyId === row._id}
                      onClick={() => void decide(row._id, "reject")}
                    >
                      Reject
                    </SecondaryButton>
                    <PrimaryButton
                      type="button"
                      disabled={busyId === row._id || blockers.length > 0}
                      onClick={() => void decide(row._id, "approve")}
                    >
                      {busyId === row._id ? "Saving…" : "Approve and deduct"}
                    </PrimaryButton>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
