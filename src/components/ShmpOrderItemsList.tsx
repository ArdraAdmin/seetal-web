"use client";

import { useState } from "react";
import { ProductThumb } from "@/components/ProductImage";
import { downloadShmpOrderBarcodes } from "@/lib/shmp-api";
import { orderCardCartonRatioLabel } from "@/lib/shmp-order-card";
import {
  productionStatusClass,
  shmpOrderItemViews,
  type ShmpOrderDetailLine,
  type ShmpOrderProductDetail,
} from "@/lib/shmp-order-item";

function safeFilePart(value: string) {
  return value.replace(/[\\/:*?"<>|]+/g, "-").trim();
}

export function ShmpOrderItemsList({
  lines,
  productDetails,
  orderId,
  invoiceNo,
  canDownloadBarcode = false,
  onError,
}: {
  lines?: ShmpOrderDetailLine[] | null;
  productDetails?: ShmpOrderProductDetail[] | null;
  orderId?: string;
  invoiceNo?: string;
  canDownloadBarcode?: boolean;
  onError?: (message: string) => void;
}) {
  const items = shmpOrderItemViews(lines, productDetails);
  const [barcodeProductId, setBarcodeProductId] = useState<string | null>(null);

  async function downloadItemBarcode(productId: string, itemRef: string) {
    if (!orderId || !productId || barcodeProductId) return;
    setBarcodeProductId(productId);
    try {
      const invoice = safeFilePart(invoiceNo || orderId) || "order";
      const ref = safeFilePart(itemRef);
      await downloadShmpOrderBarcodes(
        orderId,
        `${invoice}${ref ? `-${ref}` : ""}-barcode.pdf`,
        productId,
      );
    } catch (error) {
      onError?.(
        error instanceof Error ? error.message : "Could not download barcode",
      );
    } finally {
      setBarcodeProductId(null);
    }
  }

  if (!items.length) {
    return <p className="text-sm text-slate-500">No items on this order.</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const ratioLabel = orderCardCartonRatioLabel({
          cartonRatioKind: item.cartonRatioKind,
          cartonRatioValue: item.cartonRatioValue,
          ratio: item.ratio,
        });
        return (
          <div
            key={item.key}
            className="rounded-xl border border-line/60 p-3 text-sm"
          >
            <div className="flex items-start gap-3">
              <ProductThumb imagePath={item.imagePath} name={item.name} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-ink">{item.name}</p>
                    {item.ref ? (
                      <p className="text-xs text-slate-500">{item.ref}</p>
                    ) : null}
                    {ratioLabel ? (
                      <p className="mt-1 text-xs text-slate-600">{ratioLabel}</p>
                    ) : null}
                    {item.notes ? (
                      <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">
                        {item.notes}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${productionStatusClass(item.status)}`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600">{item.qtyLine}</p>
                {item.workers.length ? (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {item.workers.map((worker, index) => (
                      <li key={`${item.key}-${index}`}>
                        {worker.name} · {worker.qtyLabel}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    No packing recorded yet
                  </p>
                )}
                {canDownloadBarcode && item.productId ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      disabled={barcodeProductId === item.productId}
                      onClick={() =>
                        void downloadItemBarcode(item.productId, item.ref)
                      }
                      className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                    >
                      {barcodeProductId === item.productId
                        ? "Downloading…"
                        : "Download barcode"}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
