"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  deleteWarehouseOrders,
  downloadWarehouseActionSheet,
  fetchLoadedWarehouseOrders,
  canEditSundayDelivery,
  fetchWarehouseTabPage,
  getAllWarehouseOrders,
  loadSundayDeliverySetting,
  sendWarehouseActionSheet,
  unloadWarehouseOrder,
  updateSundayDeliverySetting,
  type DeleteWarehouseOrdersProgress,
  type WarehouseActionTag,
  type WarehouseTabIndex,
} from "@/lib/api";
import { isAdmin, isSuperAdmin } from "@/lib/auth";
import type { PendingOrder, WarehouseCounts } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from "@/components/ui";
import {
  assigneeLabel,
  invoiceLabel,
  formatDisplayDate,
  formatOrderPlacedLabel,
  parseWarehouseListTab,
  sortPendingWarehouseOrders,
  warehouseDeliveredDetailHref,
  warehouseListStatus,
  warehouseOpenStep,
  storeDescription,
  storeMarks,
  storeTitle,
  warehouseBasePath,
} from "@/lib/warehouse";
import { downloadLoadingListOffline } from "@/lib/warehouse-list-download";
import { warehouseListAllowed } from "@/lib/warehouse-list-access";

const ADMIN_DELETE_TABS = new Set<WarehouseTabIndex>([0, 1, 2]);

const TABS: { id: WarehouseTabIndex; label: string }[] = [
  { id: 0, label: "Pending" },
  { id: 1, label: "Upcoming" },
  { id: 2, label: "Delivered" },
  { id: 4, label: "Loaded" },
];

function mergeWarehouseOrders(
  todayOrders: PendingOrder[],
  overdueOrders: PendingOrder[],
) {
  const seen = new Set<string>();
  const merged: PendingOrder[] = [];
  for (const order of [...todayOrders, ...overdueOrders]) {
    const id = String(order._id || "");
    if (id && seen.has(id)) continue;
    if (id) seen.add(id);
    merged.push(order);
  }
  return merged;
}

function appendOrders(current: PendingOrder[], incoming: PendingOrder[]) {
  return mergeWarehouseOrders(current, incoming);
}

const ACTION_BUTTONS: {
  tag: WarehouseActionTag;
  label: string;
  className: string;
}[] = [
  {
    tag: "customs",
    label: "Custom List",
    className: "bg-[#f59e0b] hover:bg-[#d97706]",
  },
  {
    tag: "daily",
    label: "Zero List",
    className: "bg-[#2563eb] hover:bg-[#1d4ed8]",
  },
  {
    tag: "loading",
    label: "Loading List",
    className: "bg-[#16a34a] hover:bg-[#15803d]",
  },
];

type CheckFilter = "pending" | "first" | "double" | "unloaded";

const CHECK_FILTERS: { id: CheckFilter; label: string }[] = [
  { id: "pending", label: "Pending" },
  { id: "first", label: "First check" },
  { id: "double", label: "Double check" },
  { id: "unloaded", label: "Unloaded" },
];

function checkStatus(order: PendingOrder) {
  if (order.status === "Order Removed") {
    return { label: "Order removed", className: "bg-brand/15 text-ink" };
  }
  if (order.unloaded) {
    return { label: "Unloaded", className: "bg-violet-100 text-violet-800" };
  }
  if (order.loadCheck) {
    return { label: "Load check", className: "bg-emerald-100 text-emerald-800" };
  }
  if (order.doubleCheck) {
    return { label: "Double check", className: "bg-sky-100 text-sky-800" };
  }
  if (order.firstCheck) {
    return { label: "First check", className: "bg-brand/20 text-ink" };
  }
  if (String(order.status || "").toLowerCase() === "confirmed") {
    return { label: "Confirmed", className: "bg-emerald-100 text-emerald-800" };
  }
  return { label: "Pending", className: "bg-red-100 text-red-800" };
}

export default function WarehousePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const base = warehouseBasePath(pathname);
  const adminUser = isAdmin(user);
  const initialTab = parseWarehouseListTab(searchParams.get("tab"));
  const [tab, setTab] = useState<WarehouseTabIndex>(initialTab);
  const [orders, setOrders] = useState<PendingOrder[]>([]);
  const [counts, setCounts] = useState<WarehouseCounts | null>(null);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sendingAction, setSendingAction] = useState<WarehouseActionTag | null>(
    null,
  );
  const [actionMenu, setActionMenu] = useState<WarehouseActionTag | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [deleteProgress, setDeleteProgress] =
    useState<DeleteWarehouseOrdersProgress | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [overduePage, setOverduePage] = useState(1);
  const [todayOrders, setTodayOrders] = useState<PendingOrder[]>([]);
  const [overdueOrders, setOverdueOrders] = useState<PendingOrder[]>([]);
  const [todayHasMore, setTodayHasMore] = useState(false);
  const [overdueHasMore, setOverdueHasMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const [sundayDelivery, setSundayDelivery] = useState(false);
  const [canToggleSunday, setCanToggleSunday] = useState(
    () => isSuperAdmin(user),
  );
  const [savingSunday, setSavingSunday] = useState(false);
  const [statusFilter, setStatusFilter] = useState<CheckFilter | null>(null);
  const [unloadingId, setUnloadingId] = useState<string | null>(null);

  const canManageOrders = adminUser && ADMIN_DELETE_TABS.has(tab);
  const displayOrders =
    tab === 0
      ? sortPendingWarehouseOrders(mergeWarehouseOrders(todayOrders, overdueOrders))
      : orders;
  const visibleOrders =
    tab === 0 && statusFilter
      ? displayOrders.filter((order) => warehouseListStatus(order) === statusFilter)
      : displayOrders;
  const statusCounts = { pending: 0, first: 0, double: 0, unloaded: 0 };
  if (tab === 0) {
    for (const order of displayOrders) {
      const status = warehouseListStatus(order);
      if (status !== "loaded") statusCounts[status] += 1;
    }
  }
  const orderIds = visibleOrders
    .map((order) => String(order._id || ""))
    .filter(Boolean);
  const allSelected =
    canManageOrders &&
    orderIds.length > 0 &&
    orderIds.every((id) => selected.has(id));

  const load = useCallback(
    async (tabIndex: WarehouseTabIndex, tag = "") => {
      if (!user?.id) return;
      if (tabIndex === 4) {
        setLoading(true);
        setError(null);
        setSelected(new Set());
        setConfirmDeleteOpen(false);
        setDeleteProgress(null);
        try {
          const loaded = await fetchLoadedWarehouseOrders(user.id);
          const needle = tag.trim().toLowerCase();
          const filtered = needle
            ? loaded.filter((order) => {
                const store =
                  order.store && typeof order.store === "object"
                    ? order.store
                    : undefined;
                const haystack = [
                  store?.storeName,
                  store?.name,
                  store?.marks,
                  store?.alias,
                  order.tempOrderInvoiceNo,
                  order.invoiceNumber,
                ]
                  .map((part) => String(part || "").toLowerCase())
                  .join(" ");
                return haystack.includes(needle);
              })
            : loaded;
          setOrders(filtered);
          setTodayOrders([]);
          setOverdueOrders([]);
          setCounts(null);
          setTab(4);
          setAppliedQuery(tag);
          setPage(1);
          setHasMore(false);
        } catch (e) {
          setError(e instanceof Error ? e.message : "Failed to load loaded orders");
          setTab(4);
        } finally {
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      setError(null);
      setSelected(new Set());
      setConfirmDeleteOpen(false);
      setDeleteProgress(null);
      setHasMore(false);
      try {
        if (tabIndex === 0) {
          // Upcoming is included only to pull unloaded orders back onto Pending.
          const [today, overdue, upcoming] = await Promise.all([
            fetchWarehouseTabPage(user.id, 1, 0, tag),
            fetchWarehouseTabPage(user.id, 1, 3, tag),
            fetchWarehouseTabPage(user.id, 1, 1, tag),
          ]);
          const unloadedUpcoming = upcoming.orders.filter(
            (order) => warehouseListStatus(order) === "unloaded",
          );
          const overdueWithUnloaded = mergeWarehouseOrders(
            overdue.orders,
            unloadedUpcoming,
          );
          const todayMore = today.fetchedCount >= today.pageSize;
          const overdueMore = overdue.fetchedCount >= overdue.pageSize;
          setTodayOrders(today.orders);
          setOverdueOrders(overdueWithUnloaded);
          setOrders(
            mergeWarehouseOrders(today.orders, overdueWithUnloaded),
          );
          setCounts(today.counts ?? null);
          setTab(0);
          setAppliedQuery(tag);
          setPage(1);
          setOverduePage(1);
          setTodayHasMore(todayMore);
          setOverdueHasMore(overdueMore);
          setHasMore(todayMore || overdueMore);
        } else {
          const data = await fetchWarehouseTabPage(user.id, 1, tabIndex, tag);
          setTodayOrders([]);
          setOverdueOrders([]);
          setOrders(data.orders);
          setCounts(data.counts ?? null);
          setTab(tabIndex);
          setAppliedQuery(tag);
          setPage(1);
          setOverduePage(1);
          setTodayHasMore(false);
          setOverdueHasMore(false);
          setHasMore(data.fetchedCount >= data.pageSize);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load warehouse orders");
      } finally {
        setLoading(false);
      }
    },
    [user?.id],
  );

  useEffect(() => {
    void loadSundayDeliverySetting().then((enabled) => {
      setSundayDelivery(enabled);
      setCanToggleSunday(canEditSundayDelivery() || isSuperAdmin(user));
    });
    void load(initialTab);
    if (user?.id) {
      void fetchLoadedWarehouseOrders(user.id).catch(() => undefined);
    }
    // Initial tab comes from ?tab= (e.g. back from delivered detail).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, user?.id]);

  async function onSundayDelivery(next: boolean) {
    setSavingSunday(true);
    try {
      const saved = await updateSundayDeliverySetting(next);
      setSundayDelivery(saved);
      toast(
        saved
          ? "Sunday delivery is on"
          : "Sunday delivery is off. Pending shows Monday.",
        "success",
      );
      await load(tab, appliedQuery);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update Sunday delivery", "error");
    } finally {
      setSavingSunday(false);
    }
  }

  async function loadMore() {
    if (!user?.id || tab === 4 || loading || loadingMore || loadingAll || !hasMore) {
      return;
    }
    setLoadingMore(true);
    try {
      if (tab === 0) {
        const nextTodayPage = todayHasMore ? page + 1 : page;
        const nextOverduePage = overdueHasMore ? overduePage + 1 : overduePage;
        const [today, overdue] = await Promise.all([
          todayHasMore
            ? fetchWarehouseTabPage(user.id, nextTodayPage, 0, appliedQuery)
            : Promise.resolve(null),
          overdueHasMore
            ? fetchWarehouseTabPage(user.id, nextOverduePage, 3, appliedQuery)
            : Promise.resolve(null),
        ]);
        const nextToday = today
          ? appendOrders(todayOrders, today.orders)
          : todayOrders;
        const nextOverdue = overdue
          ? appendOrders(overdueOrders, overdue.orders)
          : overdueOrders;
        const todayMore = today
          ? today.fetchedCount >= today.pageSize
          : todayHasMore;
        const overdueMore = overdue
          ? overdue.fetchedCount >= overdue.pageSize
          : overdueHasMore;
        setTodayOrders(nextToday);
        setOverdueOrders(nextOverdue);
        setOrders(mergeWarehouseOrders(nextToday, nextOverdue));
        setPage(nextTodayPage);
        setOverduePage(nextOverduePage);
        setTodayHasMore(todayMore);
        setOverdueHasMore(overdueMore);
        setHasMore(todayMore || overdueMore);
      } else {
        const nextPage = page + 1;
        const data = await fetchWarehouseTabPage(
          user.id,
          nextPage,
          tab,
          appliedQuery,
        );
        setOrders((prev) => {
          const seen = new Set(prev.map((order) => String(order._id || "")));
          const merged = [...prev];
          for (const order of data.orders) {
            const id = String(order._id || "");
            if (!id || seen.has(id)) continue;
            seen.add(id);
            merged.push(order);
          }
          return merged;
        });
        setPage(nextPage);
        setHasMore(data.fetchedCount >= data.pageSize);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to load more orders", "error");
    } finally {
      setLoadingMore(false);
    }
  }

  async function loadAll() {
    if (!user?.id || tab === 4 || loading || loadingMore || loadingAll || !hasMore) {
      return;
    }
    setLoadingAll(true);
    try {
      if (tab === 0) {
        const [today, overdue] = await Promise.all([
          getAllWarehouseOrders(user.id, 0, appliedQuery, 80),
          getAllWarehouseOrders(user.id, 3, appliedQuery, 20),
        ]);
        setTodayOrders(today.orders);
        setOverdueOrders(overdue.orders);
        setOrders(mergeWarehouseOrders(today.orders, overdue.orders));
        setTodayHasMore(false);
        setOverdueHasMore(false);
        setHasMore(false);
      } else {
        const data = await getAllWarehouseOrders(
          user.id,
          tab,
          appliedQuery,
          tab === 2 ? 6 : 80,
        );
        setOrders(data.orders);
        if (data.counts) setCounts(data.counts);
        setHasMore(false);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to load all orders", "error");
    } finally {
      setLoadingAll(false);
    }
  }

  function toggleOrder(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelected(new Set());
      return;
    }
    setSelected(new Set(orderIds));
  }

  function requestDeleteSelected() {
    if (!canManageOrders || selected.size === 0 || deleting) return;
    setConfirmDeleteOpen(true);
  }

  async function deleteSelected() {
    if (!canManageOrders || selected.size === 0 || deleting) return;
    const ids = [...selected];
    setDeleting(true);
    setDeleteProgress({
      total: ids.length,
      deleted: 0,
      failed: 0,
      remaining: ids.length,
    });
    try {
      const result = await deleteWarehouseOrders(ids, setDeleteProgress);
      if (result.failed > 0) {
        toast(
          `Deleted ${result.deleted} of ${result.total}. ${result.failed} failed.`,
          "info",
        );
      } else {
        toast(
          result.deleted === 1
            ? "Order deleted"
            : `${result.deleted} orders deleted`,
          "success",
        );
      }
      setSelected(new Set());
      setConfirmDeleteOpen(false);
      setDeleteProgress(null);
      await load(tab, appliedQuery);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to delete orders", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function onUnload(orderId: string) {
    if (!user?.id || !orderId || unloadingId) return;
    setUnloadingId(orderId);
    try {
      await unloadWarehouseOrder(orderId, user.id);
      toast("Order marked as unloaded", "success");
      // Unloaded orders return to the Pending list (bottom / Unloaded filter).
      await load(0, appliedQuery);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unload failed", "error");
    } finally {
      setUnloadingId(null);
    }
  }

  async function sendAction(tag: WarehouseActionTag) {
    if (!user?.id || sendingAction) return;
    setActionMenu(null);
    setSendingAction(tag);
    try {
      await sendWarehouseActionSheet(tag, user.id);
      toast("Email sent", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to send email", "error");
    } finally {
      setSendingAction(null);
    }
  }

  async function downloadAction(tag: WarehouseActionTag) {
    if (!user?.id || sendingAction) return;
    setActionMenu(null);
    setSendingAction(tag);
    try {
      if (tag === "loading") {
        await downloadLoadingListOffline(user.id);
      } else {
        await downloadWarehouseActionSheet(tag);
      }
      toast("Download started", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Failed to download list", "error");
    } finally {
      setSendingAction(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Warehouse"
        subtitle="Open an order to run first check, double check, and load verification."
        actions={
          <SecondaryButton
            type="button"
            disabled={loading}
            onClick={() => void load(tab, appliedQuery)}
          >
            Refresh
          </SecondaryButton>
        }
      />

      {canToggleSunday || isSuperAdmin(user) ? (
        <Card className="mb-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-ink">Sunday Delivery</p>
              <p className="mt-0.5 text-sm text-slate-500">
                Off: Saturday pending shows Monday. On: Sunday dates are allowed.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sundayDelivery}
              aria-label="Sunday Delivery"
              disabled={savingSunday}
              onClick={() => void onSundayDelivery(!sundayDelivery)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                sundayDelivery ? "bg-brand" : "bg-slate-300"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                  sundayDelivery ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </Card>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setStatusFilter(null);
              void load(item.id, appliedQuery);
            }}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === item.id
                ? "bg-brand text-black"
                : "border border-line bg-white text-black hover:bg-[#f7f5f0]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <Card className="mb-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 w-full flex-1 sm:min-w-[220px]">
              <TextField
                label="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Store, invoice, or marks"
                onKeyDown={(e) => {
                  if (e.key === "Enter") void load(tab, query.trim());
                }}
              />
            </div>
            <PrimaryButton
              type="button"
              onClick={() => void load(tab, query.trim())}
            >
              Search
            </PrimaryButton>
            {appliedQuery ? (
              <SecondaryButton
                type="button"
                onClick={() => {
                  setQuery("");
                  void load(tab, "");
                }}
              >
                Clear
              </SecondaryButton>
            ) : null}
          </div>
        </Card>

      {tab === 0 && counts ? (
        <Card className="mb-5">
          <p className="text-center text-base font-semibold text-black">
            Total cartons: {counts.totalPkgCount}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {CHECK_FILTERS.map((item) => (
              <SummaryStat
                key={item.id}
                label={item.label}
                value={statusCounts[item.id]}
                active={statusFilter === item.id}
                onClick={() =>
                  setStatusFilter((current) =>
                    current === item.id ? null : item.id,
                  )
                }
              />
            ))}
          </div>
        </Card>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-3">
        {ACTION_BUTTONS.filter(
          (action) =>
            warehouseListAllowed(user, action.tag) &&
            (action.tag !== "daily" || tab === 0),
        ).map(
          (action) => {
            const busy = sendingAction === action.tag;
            const open = actionMenu === action.tag;
            return (
              <div key={action.tag} className="relative min-w-[8.5rem] flex-1 sm:flex-none">
                <button
                  type="button"
                  disabled={sendingAction !== null}
                  onClick={() =>
                    setActionMenu((current) =>
                      current === action.tag ? null : action.tag,
                    )
                  }
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-70 ${action.className}`}
                >
                  {busy ? "Working…" : action.label}
                </button>
                {open ? (
                  <div className="absolute left-0 z-20 mt-2 w-48 overflow-hidden rounded-xl border border-line bg-white shadow-lg">
                    <button
                      type="button"
                      className="block w-full px-4 py-2.5 text-left text-sm font-medium text-ink hover:bg-[#f7f5f0]"
                      onClick={() => void sendAction(action.tag)}
                    >
                      Send on Email
                    </button>
                    <button
                      type="button"
                      className="block w-full border-t border-line px-4 py-2.5 text-left text-sm font-medium text-ink hover:bg-[#f7f5f0]"
                      onClick={() => void downloadAction(action.tag)}
                    >
                      Download Offline
                    </button>
                  </div>
                ) : null}
              </div>
            );
          },
        )}
      </div>

      {loading ? (
          <LoadingState label="Loading warehouse orders…" />
        ) : error ? (
          <ErrorState
            message={error}
            onRetry={() => void load(tab, appliedQuery)}
          />
        ) : visibleOrders.length === 0 ? (
          <EmptyState
            title={
              statusFilter
                ? `No ${CHECK_FILTERS.find((item) => item.id === statusFilter)?.label.toLowerCase()} orders`
                : "No warehouse orders"
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600">
                Showing {visibleOrders.length} order{visibleOrders.length === 1 ? "" : "s"}
                {canManageOrders && selected.size > 0
                  ? ` · ${selected.size} selected`
                  : ""}
              </p>
              {canManageOrders ? (
                <div className="flex flex-wrap items-center gap-2">
                  <SecondaryButton
                    type="button"
                    disabled={visibleOrders.length === 0 || deleting}
                    onClick={toggleSelectAll}
                  >
                    {allSelected ? "Deselect all" : "Select all"}
                  </SecondaryButton>
                  <SecondaryButton
                    type="button"
                    disabled={selected.size === 0 || deleting}
                    onClick={requestDeleteSelected}
                    className="inline-flex items-center gap-1.5 border-red-200 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2} />
                    {deleting && deleteProgress
                      ? `Deleting ${deleteProgress.deleted}/${deleteProgress.total}`
                      : deleting
                        ? "Deleting…"
                        : selected.size > 0
                          ? `Delete (${selected.size})`
                          : "Delete"}
                  </SecondaryButton>
                </div>
              ) : null}
            </div>
            {visibleOrders.map((order, index) => {
              const status = checkStatus(order);
              const title = storeTitle(order) || "Store";
              const marks = storeMarks(order);
              const description = storeDescription(order);
              const invoice = invoiceLabel(order);
              const pkg = order.totalPkg;
              const placed = formatOrderPlacedLabel(order.createdAt);
              const rowKey = order._id || `order-${index}`;
              const orderId = String(order._id || "");
              const href =
                tab === 2
                  ? warehouseDeliveredDetailHref(base, orderId)
                  : orderId
                    ? `${base}/${orderId}?step=${warehouseOpenStep(order)}`
                    : "";
              const checked = Boolean(orderId) && selected.has(orderId);
              const showUnload =
                tab === 4 &&
                Boolean(orderId) &&
                Boolean(order.loadCheck) &&
                !order.unloaded;
              const unloadBusy = unloadingId === orderId;
              const details = (
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">
                    {formatDisplayDate(order.date)}
                  </p>
                  <p className="mt-1 font-semibold text-black">{title}</p>
                  {marks ? (
                    <p className="mt-0.5 text-sm font-medium text-slate-700">
                      {marks}
                    </p>
                  ) : null}
                  <p className="mt-1 text-sm text-slate-600">
                    {[description, invoice].filter(Boolean).join(" · ") || "—"}
                  </p>
                  {placed ? (
                    <p className="mt-1 text-xs font-semibold text-slate-700">
                      Placed {placed}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-slate-500">
                    Assignee {assigneeLabel(order)}
                    {pkg != null
                      ? ` · ${order.firstCheck ? "" : "Approx: "}${pkg} PKGS`
                      : ""}
                    {order.isGRV ? " · GRV" : ""}
                  </p>
                </div>
              );
              const actions = (
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span
                    className={`inline-flex h-fit rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}
                  >
                    {status.label}
                  </span>
                  {showUnload ? (
                    <button
                      type="button"
                      disabled={Boolean(unloadingId)}
                      onClick={() => void onUnload(orderId)}
                      className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {unloadBusy ? "Unloading…" : "Unload"}
                    </button>
                  ) : null}
                </div>
              );
              const body = (
                <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  {href ? (
                    <Link
                      href={href}
                      className="min-w-0 flex-1 rounded-lg hover:bg-[#f7f5f0]"
                    >
                      {details}
                    </Link>
                  ) : (
                    details
                  )}
                  {actions}
                </div>
              );
              if (!canManageOrders) {
                return (
                  <div
                    key={rowKey}
                    className="rounded-xl border border-line bg-white p-4"
                  >
                    {body}
                  </div>
                );
              }
              return (
                <div
                  key={rowKey}
                  className={`flex items-start gap-3 rounded-xl border bg-white p-4 ${
                    checked ? "border-brand" : "border-line"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-brand"
                    checked={checked}
                    disabled={!orderId || deleting}
                    aria-label={`Select order ${title}`}
                    onChange={() => {
                      if (orderId) toggleOrder(orderId);
                    }}
                  />
                  {body}
                </div>
              );
            })}
            {hasMore ? (
              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <SecondaryButton
                  type="button"
                  disabled={loadingMore || loadingAll}
                  onClick={() => void loadMore()}
                  className="w-full sm:w-auto"
                >
                  {loadingMore ? "Loading…" : "Load more"}
                </SecondaryButton>
                <SecondaryButton
                  type="button"
                  disabled={loadingMore || loadingAll}
                  onClick={() => void loadAll()}
                  className="w-full sm:w-auto"
                >
                  {loadingAll ? "Loading…" : "Load all"}
                </SecondaryButton>
              </div>
            ) : null}
          </div>
        )}

      {confirmDeleteOpen ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-4 sm:items-center">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="warehouse-delete-title"
            aria-describedby="warehouse-delete-desc"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-5 shadow-sm"
          >
            <h2
              id="warehouse-delete-title"
              className="text-base font-semibold text-ink"
            >
              {deleting ? "Deleting orders" : "Delete orders"}
            </h2>
            {deleting && deleteProgress ? (
              <div id="warehouse-delete-desc" className="mt-3 space-y-3">
                <p className="text-sm text-slate-600">
                  Deleted {deleteProgress.deleted} of {deleteProgress.total}
                  {deleteProgress.remaining > 0
                    ? ` · ${deleteProgress.remaining} remaining`
                    : ""}
                  {deleteProgress.failed > 0
                    ? ` · ${deleteProgress.failed} failed`
                    : ""}
                </p>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand transition-[width] duration-200"
                    style={{
                      width: `${
                        deleteProgress.total > 0
                          ? Math.min(
                              100,
                              ((deleteProgress.deleted + deleteProgress.failed) /
                                deleteProgress.total) *
                                100,
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <p id="warehouse-delete-desc" className="mt-2 text-sm text-slate-600">
                This action can&apos;t be undone. Are you sure you want to delete
                {selected.size === 1
                  ? " this order"
                  : ` these ${selected.size} orders`}
                ?
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <SecondaryButton
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  setDeleteProgress(null);
                }}
              >
                Cancel
              </SecondaryButton>
              <SecondaryButton
                type="button"
                disabled={deleting || selected.size === 0}
                onClick={() => void deleteSelected()}
                className="border-red-200 text-red-700 hover:bg-red-50"
              >
                {deleting
                  ? deleteProgress
                    ? `${deleteProgress.deleted}/${deleteProgress.total}`
                    : "Deleting…"
                  : "Delete"}
              </SecondaryButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SummaryStat({
  label,
  value,
  active,
  onClick,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border px-3 py-3 text-center ${
        active
          ? "border-brand bg-brand/20"
          : "border-line bg-[#f7f5f0] hover:bg-[#efeadd]"
      }`}
    >
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <p className="mt-1 text-xl font-semibold text-black">{value}</p>
    </button>
  );
}
