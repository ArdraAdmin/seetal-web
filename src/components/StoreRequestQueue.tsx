"use client";

import { useCallback, useEffect, useState } from "react";
import {
  approveStoreRequest,
  listStoreRequests,
  rejectStoreRequest,
  type StoreRequestRow,
} from "@/lib/api";
import { useAuth } from "@/components/AuthProvider";
import { userCanApprove } from "@/lib/approval-access";
import { StoreRequestDetailDialog } from "@/components/StoreRequestDetailDialog";
import { useToast } from "@/components/Toast";
import { formatOrderPlacedLabel } from "@/lib/warehouse";
import { Card, PrimaryButton, SecondaryButton } from "@/components/ui";

function approvedLabel(row: StoreRequestRow) {
  const name = row.reviewedByName?.trim() || "Unknown";
  const when = formatOrderPlacedLabel(row.reviewedAt);
  return when ? `Approved by ${name} · ${when}` : `Approved by ${name}`;
}

export function StoreRequestQueue({
  environment,
  showHistory = false,
}: {
  environment?: "stl" | "shmp";
  showHistory?: boolean;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<StoreRequestRow[]>([]);
  const [history, setHistory] = useState<StoreRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(showHistory);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<StoreRequestRow | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const portal = environment === "shmp" ? "shmp" : "selling";
  const canReview = userCanApprove(user, "stores", portal);

  const load = useCallback(async () => {
    if (!user?.id || !canReview) {
      setRows([]);
      setHistory([]);
      setLoading(false);
      setHistoryLoading(false);
      return;
    }
    setLoading(true);
    if (showHistory) setHistoryLoading(true);
    try {
      const pending = listStoreRequests(user.id, environment, "pending");
      const approved = showHistory
        ? listStoreRequests(user.id, environment, "approved")
        : Promise.resolve({ requests: [] as StoreRequestRow[] });
      const [data, past] = await Promise.all([pending, approved]);
      setRows(data.requests || []);
      setHistory(past.requests || []);
    } catch {
      setRows([]);
      setHistory([]);
    } finally {
      setLoading(false);
      setHistoryLoading(false);
    }
  }, [canReview, environment, showHistory, user]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!canReview) return null;
  const pendingVisible = loading || rows.length > 0;
  const historyVisible = showHistory;
  if (!pendingVisible && !historyVisible) return null;
  const viewingPending = viewing?.status !== "approved";

  async function onApprove(row: StoreRequestRow) {
    if (!user?.id) return;
    setBusyId(row.id);
    try {
      const saved = await approveStoreRequest(user.id, row.id);
      toast(
        saved.store?.uid
          ? `${row.storeName} approved as ${saved.store.uid}`
          : `${row.storeName} approved`,
        "success",
      );
      setViewing(null);
      setRejecting(null);
      setNote("");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not approve the store", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function onReject(row: StoreRequestRow) {
    if (!user?.id) return;
    setBusyId(row.id);
    try {
      await rejectStoreRequest(user.id, row.id, note.trim());
      toast(`${row.storeName} rejected`, "success");
      setViewing(null);
      setRejecting(null);
      setNote("");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not reject the store", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
    {pendingVisible ? (
    <Card className="mb-5">
      <h2 className="font-semibold text-ink">Stores waiting for approval</h2>
      <p className="mt-1 text-xs text-slate-500">
        A salesman submitted these. Open details to review the full store before
        approving. Approving creates the store and assigns the next store code.
      </p>
      {loading ? (
        <p className="mt-3 text-sm text-slate-500">Loading store requests…</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-xl border border-line p-3">
              <p className="font-medium text-ink">{row.storeName}</p>
              <p className="mt-1 text-xs text-slate-500">
                {row.environment === "shmp" ? "SHMP" : "STL"}
                {row.requestedByName ? ` · ${row.requestedByName}` : ""}
                {row.city ? ` · ${row.city}` : ""}
                {row.country ? `, ${row.country}` : ""}
              </p>
              {row.addressLine1 ? (
                <p className="mt-1 text-sm text-slate-700">{row.addressLine1}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <SecondaryButton
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => {
                    setViewing(row);
                    setRejecting(null);
                    setNote("");
                  }}
                >
                  View details
                </SecondaryButton>
                <PrimaryButton
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void onApprove(row)}
                >
                  Approve
                </PrimaryButton>
                <SecondaryButton
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => {
                    setRejecting(row.id);
                    setNote("");
                  }}
                >
                  Reject
                </SecondaryButton>
              </div>
              {rejecting === row.id && viewing?.id !== row.id ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Note for the salesman"
                    aria-label="Rejection note"
                    className="min-w-0 flex-1 rounded-lg border border-line px-3 py-2 text-sm"
                  />
                  <SecondaryButton
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void onReject(row)}
                  >
                    Confirm reject
                  </SecondaryButton>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

    </Card>
    ) : null}

    {historyVisible ? (
      <Card className="mb-5">
        <h2 className="font-semibold text-ink">Approved stores</h2>
        <p className="mt-1 text-xs text-slate-500">
          Stores that were approved earlier, and the person who approved them.
        </p>
        {historyLoading ? (
          <p className="mt-3 text-sm text-slate-500">Loading approved stores…</p>
        ) : history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No stores have been approved yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {history.map((row) => (
              <li key={row.id} className="rounded-xl border border-line p-3">
                <p className="font-medium text-ink">{row.storeName}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {row.environment === "shmp" ? "SHMP" : "STL"}
                  {row.city ? ` · ${row.city}` : ""}
                  {row.country ? `, ${row.country}` : ""}
                </p>
                <p className="mt-1 text-sm text-slate-700">{approvedLabel(row)}</p>
                <div className="mt-3">
                  <SecondaryButton
                    type="button"
                    onClick={() => {
                      setViewing(row);
                      setRejecting(null);
                      setNote("");
                    }}
                  >
                    View details
                  </SecondaryButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    ) : null}

    {viewing ? (
      <StoreRequestDetailDialog
        row={viewing}
        busy={busyId === viewing.id}
        rejecting={rejecting === viewing.id}
        note={note}
        readOnly={!viewingPending}
        onNoteChange={setNote}
        onClose={() => {
          setViewing(null);
          setRejecting(null);
          setNote("");
        }}
        onApprove={() => void onApprove(viewing)}
        onStartReject={() => {
          setRejecting(viewing.id);
          setNote("");
        }}
        onConfirmReject={() => void onReject(viewing)}
      />
    ) : null}
    </>
  );
}
