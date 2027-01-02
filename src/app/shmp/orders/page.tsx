"use client";

import Link from "next/link";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { DeliverOrderDialog } from "@/components/DeliverOrderDialog";
import { ShmpOrderItemsList } from "@/components/ShmpOrderItemsList";
import { TextField } from "@/components/ui";
import { salesMoney } from "@/lib/sales";
import {
  cachedShmpOrderDetail,
  downloadShmpOrderBarcodes,
  downloadShmpOrderInvoice,
  shmpOrderDetail,
  shmpOrders,
} from "@/lib/shmp-api";
import { ensureOrderDispatch } from "@/lib/shmp-order-board";
import {
  isOrderExpanded,
  nextExpandedOrderIds,
  orderDetailsToggleLabel,
} from "@/lib/shmp-order-expand";
import type {
  ShmpOrderDetailLine,
  ShmpOrderProductDetail,
} from "@/lib/shmp-order-item";
import {
  peekOrdersBoardMemory,
  readOrdersBoardSession,
  saveOrdersBoard,
  type OrdersBoardRow,
} from "@/lib/shmp-orders-cache";
import { canDownloadShmpInvoice, canSeeShmpOrderValue } from "@/lib/shmp-permissions";
import {
  cartonProgressLabel,
  isShmpBoardInvoice,
  orderMatchesQuery,
  orderPayableAmount,
  orderSection,
  orderStatusClass,
  orderStoreName,
  ordersIncludeBoardDispatch,
  sortOrdersPendingFirst,
  wholeCartons,
  type OrderSection,
} from "@/lib/shmp-orders";

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

const SECTIONS: Array<{ id: OrderSection; label: string; empty: string }> = [
  {
    id: "pending",
    label: "Pending",
    empty: "No pending orders.",
  },
  {
    id: "ready",
    label: "Ready to deliver",
    empty: "No orders are ready to deliver.",
  },
  {
    id: "delivered",
    label: "Delivered",
    empty: "No delivered orders yet.",
  },
  {
    id: "cancelled",
    label: "Cancelled",
    empty: "No cancelled orders.",
  },
];

type OrderItemsDetail = {
  order?: {
    productDetails?: ShmpOrderProductDetail[];
  };
  lines?: ShmpOrderDetailLine[];
};

function parseSection(value: string | null): OrderSection {
  if (
    value === "ready" ||
    value === "delivered" ||
    value === "pending" ||
    value === "cancelled"
  ) {
    return value;
  }
  return "pending";
}

function ShmpOrdersPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const showOrderValue = canSeeShmpOrderValue(user);
  const canDownloadInvoice = canDownloadShmpInvoice(user);
  const [orders, setOrders] = useState<OrdersBoardRow[]>(
    () => peekOrdersBoardMemory() ?? [],
  );
  const [section, setSection] = useState<OrderSection>(
    parseSection(searchParams.get("section")),
  );
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => peekOrdersBoardMemory() === null);
  const [refreshing, setRefreshing] = useState(false);
  const [deliverOrder, setDeliverOrder] = useState<OrdersBoardRow | null>(null);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [barcodeId, setBarcodeId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [detailsById, setDetailsById] = useState<Record<string, OrderItemsDetail>>(
    {},
  );
  const [detailLoading, setDetailLoading] = useState<Record<string, boolean>>(
    {},
  );
  const [detailError, setDetailError] = useState<Record<string, string>>({});
  const requestId = useRef(0);
  const detailRequest = useRef<Record<string, number>>({});
  const expandedIdsRef = useRef<string[]>([]);
  expandedIdsRef.current = expandedIds;

  async function loadOrderItems(orderId: string) {
    if (!orderId) return;
    const cached = cachedShmpOrderDetail(orderId) as OrderItemsDetail | undefined;
    if (cached) {
      setDetailsById((current) =>
        current[orderId] ? current : { ...current, [orderId]: cached },
      );
    }
    const token = (detailRequest.current[orderId] || 0) + 1;
    detailRequest.current[orderId] = token;
    setDetailLoading((current) => ({ ...current, [orderId]: true }));
    try {
      const next = (await shmpOrderDetail(orderId)) as OrderItemsDetail;
      if (detailRequest.current[orderId] !== token) return;
      setDetailsById((current) => ({ ...current, [orderId]: next }));
      setDetailError((current) => {
        if (!current[orderId]) return current;
        const copy = { ...current };
        delete copy[orderId];
        return copy;
      });
    } catch (e) {
      if (detailRequest.current[orderId] !== token) return;
      setDetailError((current) => ({
        ...current,
        [orderId]:
          e instanceof Error ? e.message : "Could not load order items",
      }));
    } finally {
      if (detailRequest.current[orderId] === token) {
        setDetailLoading((current) => ({ ...current, [orderId]: false }));
      }
    }
  }

  function toggleOrderDetails(orderId: string) {
    const opening = !isOrderExpanded(expandedIds, orderId);
    setExpandedIds((current) => nextExpandedOrderIds(current, orderId));
    if (opening) void loadOrderItems(orderId);
  }

  async function refresh(background = false) {
    const id = ++requestId.current;
    if (!background) setLoading(true);
    setRefreshing(true);
    try {
      const list = (await shmpOrders()) as OrdersBoardRow[];
      const withDispatch = ordersIncludeBoardDispatch(list)
        ? list
        : await ensureOrderDispatch(list);
      if (id !== requestId.current) return;
      setOrders(saveOrdersBoard(withDispatch));
      setError(null);
      for (const orderId of expandedIdsRef.current) {
        void loadOrderItems(orderId);
      }
    } catch (e) {
      if (id !== requestId.current) return;
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      if (id !== requestId.current) return;
      setLoading(false);
      setRefreshing(false);
    }
  }

  useIsoLayoutEffect(() => {
    const memory = peekOrdersBoardMemory();
    const stored = memory ?? readOrdersBoardSession();
    if (memory === null && stored) {
      setOrders(stored);
      setLoading(false);
    }
    void refresh(stored !== null);
    // Cached rows paint immediately; this refresh only replaces them.
  }, []);

  useEffect(() => {
    setSection(parseSection(searchParams.get("section")));
  }, [searchParams]);

  function selectSection(next: OrderSection) {
    setSection(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("section", next);
    router.replace(`/shmp/orders?${params.toString()}`, { scroll: false });
  }

  const shmpPathOrders = useMemo(
    () => orders.filter((order) => isShmpBoardInvoice(order.tempOrderInvoiceNo)),
    [orders],
  );

  const counts = useMemo(() => {
    const tally: Record<OrderSection, number> = {
      pending: 0,
      ready: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const order of shmpPathOrders) tally[orderSection(order)] += 1;
    return tally;
  }, [shmpPathOrders]);

  const visible = useMemo(
    () =>
      sortOrdersPendingFirst(
        shmpPathOrders.filter(
          (order) =>
            orderSection(order) === section && orderMatchesQuery(order, query),
        ),
      ),
    [shmpPathOrders, query, section],
  );

  const readyCartons = useMemo(
    () =>
      wholeCartons(
        shmpPathOrders.reduce((sum, order) => {
          if (orderSection(order) !== "ready") return sum;
          return sum + (Number(order.dispatch?.ready) || 0);
        }, 0),
      ),
    [shmpPathOrders],
  );

  async function downloadInvoice(order: OrdersBoardRow) {
    const id = String(order._id || "");
    if (!id || invoiceId) return;
    setInvoiceId(id);
    setError(null);
    try {
      const name = String(order.tempOrderInvoiceNo || id).replace(
        /[\\/:*?"<>|]+/g,
        "-",
      );
      await downloadShmpOrderInvoice(id, `${name}.xlsx`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not download invoice");
    } finally {
      setInvoiceId(null);
    }
  }

  async function downloadBarcodes(order: OrdersBoardRow) {
    const id = String(order._id || "");
    if (!id || barcodeId) return;
    setBarcodeId(id);
    setError(null);
    try {
      const name = String(order.tempOrderInvoiceNo || id).replace(
        /[\\/:*?"<>|]+/g,
        "-",
      );
      await downloadShmpOrderBarcodes(id, `${name}-barcodes.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not download barcodes");
    } finally {
      setBarcodeId(null);
    }
  }

  const active = SECTIONS.find((item) => item.id === section) || SECTIONS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Orders</h1>
          <p className="mt-1 text-sm text-slate-600">
            New orders start in Pending. Packed cartons move to Ready to
            deliver. Cancelled orders stay in Cancelled. Record packing in
            Production.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh(!loading)}
          className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium"
        >
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((item) => {
          const selected = item.id === section;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => selectSection(item.id)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${
                selected
                  ? "bg-brand text-ink"
                  : "border border-line bg-white text-slate-600"
              }`}
            >
              {item.label}
              <span className="ml-2 text-xs">{counts[item.id]}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-line bg-white p-5">
        {section === "ready" && !loading ? (
          <p className="mb-4 text-sm text-slate-600">
            {readyCartons} cartons ready for delivery.
          </p>
        ) : null}
        <div className="mb-4 max-w-md">
          <TextField
            label="Search orders"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Invoice or store name"
          />
        </div>
        {loading ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : (
          <ul className="max-h-[70vh] space-y-3 overflow-y-auto text-sm">
            {visible.map((order) => {
              const id = String(order._id || "");
              const storeName = orderStoreName(order.store);
              const expanded = isOrderExpanded(expandedIds, id);
              const detail = detailsById[id];
              const itemsLoading = Boolean(detailLoading[id]);
              const itemsError = detailError[id];
              const panelId = `order-items-${id}`;
              return (
                <li
                  key={id}
                  className="rounded-xl border border-line/60 p-3"
                >
                  <Link
                    href={`/shmp/orders/${id}`}
                    className="block rounded-lg transition hover:text-brand-dark"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-ink">
                          {storeName || "Store not set"}
                        </p>
                        <p className="mt-0.5 text-brand-dark">
                          {String(order.tempOrderInvoiceNo || order._id)}
                        </p>
                      </div>
                      <div className="max-w-[14rem] shrink-0 text-right">
                        {order.status ? (
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${orderStatusClass(order.status)}`}
                          >
                            {String(order.status)}
                          </span>
                        ) : null}
                        {showOrderValue ? (
                          <p className="mt-0.5 text-xs font-medium text-ink">
                            {salesMoney(orderPayableAmount(order))}
                          </p>
                        ) : null}
                        <p className="mt-0.5 text-xs text-slate-600">
                          {cartonProgressLabel(order.dispatch)}
                        </p>
                      </div>
                    </div>
                  </Link>
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    {canDownloadInvoice ? (
                      <>
                        <button
                          type="button"
                          disabled={invoiceId === id}
                          onClick={() => void downloadInvoice(order)}
                          className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60"
                        >
                          {invoiceId === id ? "Downloading…" : "Invoice"}
                        </button>
                        <button
                          type="button"
                          disabled={barcodeId === id}
                          onClick={() => void downloadBarcodes(order)}
                          className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold disabled:opacity-60"
                        >
                          {barcodeId === id ? "Downloading…" : "Download barcode"}
                        </button>
                      </>
                    ) : null}
                    {section === "ready" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setNotice(null);
                          setDeliverOrder(order);
                        }}
                        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold"
                      >
                        Deliver
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      onClick={() => toggleOrderDetails(id)}
                      className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold"
                    >
                      {orderDetailsToggleLabel(expanded)}
                    </button>
                  </div>
                  {expanded ? (
                    <div
                      id={panelId}
                      className="mt-3 border-t border-line/60 pt-3"
                    >
                      {itemsLoading && !detail ? (
                        <p className="text-sm text-slate-500">
                          Loading order items…
                        </p>
                      ) : itemsError && !detail ? (
                        <div className="space-y-2">
                          <p className="text-sm text-red-800">{itemsError}</p>
                          <button
                            type="button"
                            onClick={() => void loadOrderItems(id)}
                            className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold"
                          >
                            Try again
                          </button>
                        </div>
                      ) : (
                        <>
                          {itemsError ? (
                            <p className="mb-2 text-sm text-red-800">
                              {itemsError}
                            </p>
                          ) : null}
                          <ShmpOrderItemsList
                            lines={detail?.lines}
                            productDetails={detail?.order?.productDetails}
                            orderId={id}
                            invoiceNo={String(order.tempOrderInvoiceNo || id)}
                            canDownloadBarcode={canDownloadInvoice}
                            onError={setError}
                          />
                        </>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
            {!shmpPathOrders.length && !error ? (
              <li className="text-slate-500">No SHMP orders yet.</li>
            ) : null}
            {shmpPathOrders.length > 0 && visible.length === 0 ? (
              <li className="text-slate-500">
                {query.trim()
                  ? "No orders match that search."
                  : active.empty}
              </li>
            ) : null}
          </ul>
        )}
      </div>

      {deliverOrder?._id ? (
        <DeliverOrderDialog
          open
          orderId={String(deliverOrder._id)}
          invoice={String(
            deliverOrder.tempOrderInvoiceNo || deliverOrder._id,
          )}
          onClose={() => setDeliverOrder(null)}
          onDone={(message) => {
            setNotice(message);
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}

export default function ShmpOrdersRoute() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
      <ShmpOrdersPage />
    </Suspense>
  );
}
