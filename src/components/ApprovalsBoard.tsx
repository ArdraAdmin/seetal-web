"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { decideApproval, getApprovalQueue } from "@/lib/api";
import { apiMessage, notifyApprovalsChanged, pendingApprovalCount } from "@/lib/approval";
import { approvalCompanyId } from "@/lib/approval-count";
import type { ApprovalOrder } from "@/lib/types";
import { ApprovalSummary } from "@/components/ApprovalViews";
import { StoreDocumentRequestQueue } from "@/components/StoreDocumentRequestQueue";
import { StoreRequestQueue } from "@/components/StoreRequestQueue";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { userCanApprove } from "@/lib/approval-access";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from "@/components/ui";

export function ApprovalsBoard({
  companyId,
  detailBase = "/admin/approvals",
}: {
  companyId?: string;
  detailBase?: string;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const portal = companyId ? "shmp" : "selling";
  const showStores = userCanApprove(user, "stores", portal);
  const showOrders = userCanApprove(user, "orders", portal);
  const [orders, setOrders] = useState<ApprovalOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ApprovalOrder | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    if (!showOrders) {
      setOrders([]);
      setLoading(false);
      setError(null);
      notifyApprovalsChanged(0);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await getApprovalQueue();
      const rows = companyId
        ? next.filter((order) => approvalCompanyId(order) === companyId)
        : next;
      setOrders(rows);
      notifyApprovalsChanged(pendingApprovalCount(rows));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load approvals");
    } finally {
      setLoading(false);
    }
  }, [companyId, showOrders]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onApprove(order: ApprovalOrder) {
    setBusyId(order._id);
    try {
      const result = await decideApproval(order._id, true);
      toast(
        apiMessage(result, "Order approved and sent to the warehouse"),
        "success",
      );
      setRejecting(null);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Approve failed", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function onReject() {
    if (!rejecting) return;
    const note = rejectNote.trim();
    if (!note) {
      toast("Please add a rejection note", "info");
      return;
    }
    setBusyId(rejecting._id);
    try {
      await decideApproval(rejecting._id, false, note);
      toast("Order rejected", "success");
      setRejecting(null);
      setRejectNote("");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Reject failed", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Approvals"
        subtitle="Orders and stores are reviewed separately. You only see the requests you are allowed to approve."
        actions={
          <SecondaryButton
            type="button"
            disabled={loading}
            onClick={() => {
              setRefreshKey((key) => key + 1);
              void load();
            }}
          >
            Refresh
          </SecondaryButton>
        }
      />

      {showStores ? (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-ink">Stores</h2>
          <p className="mt-1 mb-4 text-sm text-slate-500">
            New stores and document updates submitted by salesmen.
          </p>
          <StoreRequestQueue
            key={`stores-${refreshKey}`}
            environment={companyId ? "shmp" : undefined}
            showHistory
          />
          <StoreDocumentRequestQueue
            key={`documents-${refreshKey}`}
            environment={companyId ? "shmp" : undefined}
          />
        </section>
      ) : null}

      {showOrders ? (
      <section>
      <h2 className="mb-4 text-lg font-semibold text-ink">Orders</h2>
      {loading ? (
        <LoadingState label="Loading approvals…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : orders.length === 0 ? (
        <EmptyState title="No orders to review" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map((order) => {
            const status = String(order.approvalStatus || "pending");
            const busy = busyId === order._id;
            const isRejecting = rejecting?._id === order._id;
            return (
              <div
                key={order._id}
                className={`flex h-full flex-col rounded-xl border border-line bg-white p-4 ${
                  isRejecting ? "sm:col-span-2 lg:col-span-3" : ""
                }`}
              >
                <Link href={`${detailBase}/${order._id}`} className="block min-w-0">
                  <ApprovalSummary order={order} showSalesman />
                </Link>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <Link
                    href={`${detailBase}/${order._id}`}
                    className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0]"
                  >
                    View
                  </Link>
                  {status === "pending" && showOrders ? (
                    <>
                      <SecondaryButton
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRejecting(order);
                          setRejectNote("");
                        }}
                      >
                        Reject
                      </SecondaryButton>
                      <PrimaryButton
                        type="button"
                        disabled={busy}
                        onClick={() => void onApprove(order)}
                      >
                        {busy ? "Saving…" : "Approve"}
                      </PrimaryButton>
                    </>
                  ) : null}
                </div>
                {isRejecting ? (
                  <Card className="mt-3">
                    <p className="text-sm font-semibold text-black">Reject order</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Add a note so the salesman knows what to change.
                    </p>
                    <textarea
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      rows={4}
                      className="mt-3 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
                      placeholder="Add a note for the salesman"
                    />
                    <div className="mt-3 flex gap-2">
                      <SecondaryButton
                        type="button"
                        disabled={busy}
                        onClick={() => setRejecting(null)}
                      >
                        Cancel
                      </SecondaryButton>
                      <PrimaryButton
                        type="button"
                        disabled={busy}
                        onClick={() => void onReject()}
                      >
                        {busy ? "Saving…" : "Reject"}
                      </PrimaryButton>
                    </div>
                  </Card>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      </section>
      ) : null}

      {!showStores && !showOrders ? (
        <EmptyState title="No approval types are enabled for this account" />
      ) : null}
    </div>
  );
}
