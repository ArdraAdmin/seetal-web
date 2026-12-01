"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { SalesMonthNav } from "@/components/SalesMonthNav";
import { StatCard, fmtDateOnly } from "@/components/StlFeatureUi";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  SecondaryButton,
} from "@/components/ui";
import { monthlySalesHref, salesmanBreakdownHref } from "@/lib/admin-kpi";
import { salesMoney } from "@/lib/sales";
import {
  loadShmpMonthSales,
  salesPeriodFromQuery,
  salesmanFromDeliveries,
} from "@/lib/shmp-delivered-sales";
import {
  getAdminSalesmanBreakdown,
  type AdminSalesmanBreakdown,
} from "@/lib/stl-features-api";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export default function ShmpSalesmanSalesPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const salesId = decodeURIComponent(String(params.id || ""));
  const periodQuery = salesPeriodFromQuery(
    searchParams.get("year"),
    searchParams.get("month"),
  );
  const [data, setData] = useState<AdminSalesmanBreakdown | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id || !salesId) return;
    setLoading(true);
    setError(null);
    try {
      const [remote, delivered] = await Promise.all([
        getAdminSalesmanBreakdown(user.id, salesId, {
          companyKey: "shmp",
          year: periodQuery.year,
          month: periodQuery.month,
        }).catch(() => null),
        loadShmpMonthSales(periodQuery.year, periodQuery.month),
      ]);
      setData(salesmanFromDeliveries(delivered, salesId, remote));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load salesman sales");
    } finally {
      setLoading(false);
    }
  }, [user?.id, salesId, periodQuery.year, periodQuery.month]);

  useEffect(() => {
    void load();
  }, [load]);

  const period =
    data != null
      ? `${MONTHS[data.month - 1] ?? data.month} ${data.year}`
      : "This month";

  return (
    <div>
      <PageHeader
        title={data?.salesman.name || "Salesman"}
        subtitle={
          data?.salesman.email
            ? `${data.salesman.email} · SHMP delivered value for ${period}`
            : `SHMP delivered value for ${period}`
        }
        actions={
          <>
            <SalesMonthNav
              year={periodQuery.year}
              month={periodQuery.month}
              hrefFor={(next) => salesmanBreakdownHref(salesId, "shmp", next)}
            />
            <Link
              href={monthlySalesHref("shmp", periodQuery)}
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm hover:bg-[#f7f5f0]"
            >
              Back to sales
            </Link>
            <SecondaryButton type="button" disabled={loading} onClick={() => void load()}>
              Refresh
            </SecondaryButton>
          </>
        }
      />

      {loading && !data ? (
        <LoadingState label="Loading salesman sales…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : data ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <StatCard
              label="SHMP delivered"
              value={salesMoney(data.delivered)}
              hint={period}
            />
            <StatCard
              label="SHMP target"
              value={data.target != null ? salesMoney(data.target) : "No target set"}
              hint={
                data.progress != null
                  ? `${data.progress}% of target`
                  : "Target for this month"
              }
            />
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">By product</h2>
            {data.products.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No product sales this month.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Item code</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.products.map((product) => (
                      <tr key={product.productId}>
                        <td className="py-2 pr-3 font-medium">{product.name}</td>
                        <td className="py-2 pr-3">{product.itemCode || "-"}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {product.qty}
                        </td>
                        <td className="py-2 text-right font-medium tabular-nums">
                          {salesMoney(product.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">By store</h2>
            {data.stores.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No store sales this month.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Store</th>
                      <th className="py-2 pr-3 text-right">Orders</th>
                      <th className="py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.stores.map((store) => (
                      <tr key={store.storeId}>
                        <td className="py-2 pr-3">
                          <p className="font-medium">{store.name}</p>
                          {store.address ? (
                            <p className="text-[11px] text-slate-500">
                              {store.address}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {store.orders}
                        </td>
                        <td className="py-2 text-right font-medium tabular-nums">
                          {salesMoney(store.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Orders</h2>
            {data.orders.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No delivered orders this month.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Store</th>
                      <th className="py-2 pr-3">Invoice</th>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Placed by</th>
                      <th className="py-2 text-right">Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {data.orders.map((order) => (
                      <tr key={String(order.orderId)}>
                        <td className="py-2 pr-3 font-semibold">
                          {order.storeName || "Store not set"}
                        </td>
                        <td className="py-2 pr-3 text-brand-dark">
                          {order.invoiceNumber || String(order.orderId)}
                        </td>
                        <td className="py-2 pr-3">
                          {fmtDateOnly(order.date) || "-"}
                        </td>
                        <td className="py-2 pr-3">
                          {order.placedByName || data.salesman.name}
                        </td>
                        <td className="py-2 text-right font-medium tabular-nums">
                          {salesMoney(order.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <EmptyState title="Salesman not found" />
      )}
    </div>
  );
}
