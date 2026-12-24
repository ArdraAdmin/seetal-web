"use client";

import {
  productionStatusClass,
  shmpOrderItemViews,
  type ShmpOrderDetailLine,
  type ShmpOrderProductDetail,
} from "@/lib/shmp-order-item";

export function ShmpOrderItemsList({
  lines,
  productDetails,
}: {
  lines?: ShmpOrderDetailLine[] | null;
  productDetails?: ShmpOrderProductDetail[] | null;
}) {
  const items = shmpOrderItemViews(lines, productDetails);

  if (!items.length) {
    return <p className="text-sm text-slate-500">No items on this order.</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div
          key={item.key}
          className="rounded-xl border border-line/60 p-3 text-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-ink">{item.name}</p>
              {item.ref ? (
                <p className="text-xs text-slate-500">{item.ref}</p>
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
            <p className="mt-2 text-xs text-slate-500">No packing recorded yet</p>
          )}
        </div>
      ))}
    </div>
  );
}
