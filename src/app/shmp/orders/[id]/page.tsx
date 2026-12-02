"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { DeliverOrderDialog } from "@/components/DeliverOrderDialog";
import { useAuth } from "@/components/AuthProvider";
import {
  assignedWorkerName,
  formatOrderItemQtyLine,
  orderLineUnitLabel,
  productionStatusClass,
  ratioByProductId,
  sortOrderLinesPendingFirst,
  unitReqByProductId,
} from "@/lib/shmp-order-item";
import {
  deliveryLineName,
  deliveryTripCartons,
  deliveryVehicleLabel,
  deliveryVehicleSummary,
  tripsForOrder,
  type OrderDeliveryTrip,
} from "@/lib/shmp-order-deliveries";
import {
  cachedShmpOrderDetail,
  downloadShmpOrderInvoice,
  shmpCancelOrder,
  shmpDeliveries,
  shmpOrderDetail,
} from "@/lib/shmp-api";
import { canDownloadShmpInvoice, canEditShmpOrder } from "@/lib/shmp-permissions";
import {
  cartonProgressLabel,
  dispatchFromLines,
  isOrderCancelled,
  orderStatusClass,
  type ShmpOrderDispatch,
} from "@/lib/shmp-orders";
import { formatProductionLogDate } from "@/lib/shmp-production";

type AssignedWorker = {
  employee?: string | { _id?: string; name?: string };
  cartonQty?: number;
};

type DetailLine = {
  product?: {
    _id?: string;
    itemName?: string;
    itemRef?: string;
    unit?: string;
    ratio?: number;
  };
  ordered?: number;
  produced?: number;
  delivered?: number;
  ready?: number;
  remainingProduction?: number;
  productionStatus?: string;
  unitReq?: string;
  ratio?: number;
  assignedWorkers?: AssignedWorker[];
};

type OrderDetail = {
  order?: {
    _id?: string;
    status?: string;
    tempOrderInvoiceNo?: string;
    productDetails?: Array<{
      product?: string | { _id?: string; ratio?: number } | null;
      unitReq?: string | null;
    }>;
  };
  lines?: DetailLine[];
};

export default function ShmpOrderDetailPage() {
  const params = useParams();
  const { user } = useAuth();
  const canEdit = canEditShmpOrder(user);
  const canDownloadInvoice = canDownloadShmpInvoice(user);
  const orderId = String(params?.id || "");
  const cached = cachedShmpOrderDetail(orderId) as OrderDetail | undefined;
  const [detail, setDetail] = useState<OrderDetail | null>(cached || null);
  const [trips, setTrips] = useState<OrderDeliveryTrip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(!cached);
  const [deliverOpen, setDeliverOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  async function loadDetail() {
    if (!orderId) return;
    setLoading(true);
    try {
      const next = (await shmpOrderDetail(orderId)) as OrderDetail;
      setDetail(next);
      // Deliveries need the delivery module; orders-only users still see the order.
      const deliveryList = (await shmpDeliveries({
        tempOrderId: orderId,
      }).catch(() => [])) as OrderDeliveryTrip[];
      setTrips(
        tripsForOrder(
          Array.isArray(deliveryList) ? deliveryList : [],
          orderId,
        ),
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Detail failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const unitByProduct = unitReqByProductId(detail?.order?.productDetails);
  const ratioByProduct = ratioByProductId(detail?.order?.productDetails);
  const dispatch: ShmpOrderDispatch = dispatchFromLines(
    (detail?.lines || []).map((line) => {
      const pid = String(line.product?._id || "");
      return {
        ordered: line.ordered,
        produced: line.produced,
        delivered: line.delivered,
        ready: line.ready,
        unitReq:
          line.unitReq ||
          unitByProduct.get(pid) ||
          line.product?.unit ||
          "CARTONS",
        ratio: line.ratio || line.product?.ratio || ratioByProduct.get(pid) || 0,
      };
    }),
  );
  const invoice = detail?.order?.tempOrderInvoiceNo || orderId || "Order";
  const cancelled = isOrderCancelled(detail?.order?.status);
  const canDeliver = !cancelled && dispatch.section === "ready";
  const canCancel =
    canEdit &&
    Boolean(detail) &&
    !cancelled &&
    String(detail?.order?.status || "") !== "Delivered" &&
    dispatch.section !== "delivered";
  const itemLines = sortOrderLinesPendingFirst(detail?.lines || []);

  async function downloadInvoice() {
    if (!orderId || downloadingInvoice) return;
    setDownloadingInvoice(true);
    setError(null);
    try {
      const name = String(invoice).replace(/[\\/:*?"<>|]+/g, "-");
      await downloadShmpOrderInvoice(orderId, `${name}.xlsx`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download invoice");
    } finally {
      setDownloadingInvoice(false);
    }
  }

  async function cancelOrder() {
    if (!orderId || cancelling) return;
    const confirmed = window.confirm(
      "Cancel this order? It moves to Cancelled and cannot be packed or delivered.",
    );
    if (!confirmed) return;
    setCancelling(true);
    setNotice(null);
    setError(null);
    try {
      await shmpCancelOrder(orderId);
      setNotice("Order cancelled.");
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel order");
    } finally {
      setCancelling(false);
    }
  }
  const vehicleLabels = deliveryVehicleSummary(trips);
  const hasDeliveredCartons = (detail?.lines || []).some(
    (line) => (Number(line.delivered) || 0) > 0,
  );
  const showDeliveries = trips.length > 0 || hasDeliveredCartons;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/shmp/orders"
            className="text-sm font-medium text-brand-dark hover:underline"
          >
            ← All orders
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-ink">{invoice}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {detail?.order?.status ? (
              <span
                className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${orderStatusClass(detail.order.status)}`}
              >
                {detail.order.status}
              </span>
            ) : (
              <span>Order</span>
            )}
            {detail ? (
              <span>· {cartonProgressLabel(dispatch)}</span>
            ) : null}
          </div>
          {vehicleLabels.length ? (
            <p className="mt-1 text-sm text-slate-600">
              Delivered in {vehicleLabels.join(", ")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {canDownloadInvoice ? (
            <button
              type="button"
              disabled={downloadingInvoice}
              onClick={() => void downloadInvoice()}
              className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {downloadingInvoice ? "Downloading…" : "Invoice"}
            </button>
          ) : null}
          {canEdit && !cancelled && dispatch.section !== "delivered" ? (
            <Link
              href={`/shmp/orders/${orderId}/edit`}
              className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium"
            >
              Edit order
            </Link>
          ) : null}
          {!cancelled && dispatch.section !== "delivered" ? (
            <Link
              href={`/shmp/production/${orderId}`}
              className="rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium"
            >
              Record packing
            </Link>
          ) : null}
          {canCancel ? (
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void cancelOrder()}
              className="rounded-xl border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-60"
            >
              {cancelling ? "Cancelling…" : "Cancel order"}
            </button>
          ) : null}
          {canDeliver ? (
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setDeliverOpen(true);
              }}
              className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold"
            >
              Deliver
            </button>
          ) : null}
        </div>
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

      {loading && !detail ? (
        <p className="text-sm text-slate-500">Loading order…</p>
      ) : (
        <>
          <div className="rounded-2xl border border-line bg-white p-5">
            <h2 className="font-semibold">Order items</h2>
            <div className="mt-3 space-y-3">
              {itemLines.map((line) => {
                const pid = String(line.product?._id || "");
                const unit =
                  line.unitReq ||
                  unitByProduct.get(pid) ||
                  line.product?.unit ||
                  "CARTONS";
                const ratio =
                  line.ratio ||
                  line.product?.ratio ||
                  ratioByProduct.get(pid) ||
                  0;
                const unitLabel = orderLineUnitLabel(unit);
                return (
                  <div
                    key={pid || line.product?.itemRef}
                    className="rounded-xl border border-line/60 p-3 text-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-ink">
                          {line.product?.itemName || "Item"}
                        </p>
                        <p className="text-xs text-slate-500">
                          {line.product?.itemRef || pid}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${productionStatusClass(line.productionStatus)}`}
                      >
                        {String(line.productionStatus || "Pending")}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600">
                      {formatOrderItemQtyLine({
                        ordered: line.ordered,
                        produced: line.produced,
                        ready: line.ready,
                        delivered: line.delivered,
                        unit,
                      })}
                    </p>
                    {(line.assignedWorkers || []).length ? (
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {(line.assignedWorkers || []).map((worker, index) => (
                          <li key={`${pid}-${index}`}>
                            {assignedWorkerName(worker.employee)} ·{" "}
                            {Number(worker.cartonQty || 0)} {unitLabel}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">
                        No packing recorded yet
                      </p>
                    )}
                  </div>
                );
              })}
              {!detail?.lines?.length ? (
                <p className="text-sm text-slate-500">No items on this order.</p>
              ) : null}
            </div>
          </div>

          {showDeliveries ? (
            <div className="rounded-2xl border border-line bg-white p-5">
              <h2 className="font-semibold">Delivery vehicles</h2>
              <p className="mt-1 text-sm text-slate-600">
                Vehicles used for trips already sent for this order.
              </p>
              <div className="mt-3 space-y-3">
                {trips.map((trip, index) => {
                  const id = String(trip._id || index);
                  const when = formatProductionLogDate(trip.deliveryDate);
                  const cartons = deliveryTripCartons(trip);
                  return (
                    <div
                      key={id}
                      className="rounded-xl border border-line/60 p-3 text-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-ink">
                            {deliveryVehicleLabel(trip)}
                          </p>
                          {when ? (
                            <p className="mt-0.5 text-xs text-slate-500">{when}</p>
                          ) : null}
                        </div>
                        <p className="shrink-0 text-xs text-slate-600">
                          {cartons} cartons
                        </p>
                      </div>
                      {(trip.lines || []).length ? (
                        <ul className="mt-2 space-y-1 text-xs text-slate-600">
                          {(trip.lines || []).map((line, lineIndex) => (
                            <li key={`${id}-${lineIndex}`}>
                              {deliveryLineName(line)} ·{" "}
                              {Number(line.qty || 0)} cartons
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  );
                })}
                {!trips.length ? (
                  <p className="text-sm text-slate-500">
                    Delivered cartons are recorded, but no vehicle trips were
                    found for this order.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      )}

      <DeliverOrderDialog
        open={deliverOpen}
        orderId={orderId}
        invoice={invoice}
        onClose={() => setDeliverOpen(false)}
        onDone={(message) => {
          setNotice(message);
          void loadDetail();
        }}
      />
    </div>
  );
}
