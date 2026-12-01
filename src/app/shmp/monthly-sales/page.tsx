"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { SalesMonthNav } from "@/components/SalesMonthNav";
import { StatCard } from "@/components/StlFeatureUi";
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
  shiftSalesMonth,
  type ShmpMonthSales,
} from "@/lib/shmp-delivered-sales";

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

function monthTitle(month: number, year: number) {
  return `${MONTHS[month - 1] ?? month} ${year}`;
}

function moneyDelta(current: number, previous: number) {
  const delta = Math.round((current - previous) * 100) / 100;
  const deltaPct =
    previous > 0 ? Math.round(((delta * 100) / previous) * 10) / 10 : null;
  return { delta, deltaPct };
}

export default function ShmpMonthlySalesPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const period = salesPeriodFromQuery(
    searchParams.get("year"),
    searchParams.get("month"),
  );
  const previousPeriod = shiftSalesMonth(period.year, period.month, -1);
  const [selected, setSelected] = useState<ShmpMonthSales | null>(null);
  const [previousTotal, setPreviousTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError(null);
    try {
      const [monthSales, previousSales] = await Promise.all([
        loadShmpMonthSales(period.year, period.month),
        loadShmpMonthSales(previousPeriod.year, previousPeriod.month),
      ]);
      setSelected(monthSales);
      setPreviousTotal(previousSales.total);
    } catch (e) {
      setSelected(null);
      setError(e instanceof Error ? e.message : "Failed to load monthly sales");
    } finally {
      setLoading(false);
    }
  }, [user?.id, period.year, period.month, previousPeriod.year, previousPeriod.month]);

  useEffect(() => {
    void load();
  }, [load]);

  const salesmanMax = useMemo(
    () => Math.max(1, ...(selected?.salesmen ?? []).map((row) => row.delivered)),
    [selected],
  );
  const showingSelected =
    selected != null &&
    selected.year === period.year &&
    selected.month === period.month;
  const change = showingSelected ? moneyDelta(selected.total, previousTotal) : null;
  const monthHref = (next: { year: number; month: number }) =>
    monthlySalesHref("shmp", next);

  return (
    <div>
      <PageHeader
        title={`${monthTitle(period.month, period.year)} sales`}
        subtitle="Delivered order value for SHMP. Choose a month to see that month’s top products and sales by salesman."
        actions={
          <>
            <SalesMonthNav
              year={period.year}
              month={period.month}
              hrefFor={monthHref}
            />
            <Link
              href="/shmp"
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm hover:bg-[#f7f5f0]"
            >
              Back to dashboard
            </Link>
            <SecondaryButton type="button" disabled={loading} onClick={() => void load()}>
              Refresh
            </SecondaryButton>
          </>
        }
      />

      {loading && !showingSelected ? (
        <LoadingState label="Loading monthly sales…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : showingSelected && selected ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={monthTitle(selected.month, selected.year)}
              value={salesMoney(selected.total)}
              hint="Delivered this month"
            />
            <StatCard
              label={monthTitle(previousPeriod.month, previousPeriod.year)}
              value={salesMoney(previousTotal)}
              hint="Previous month"
            />
            <StatCard
              label="Change"
              value={`${change && change.delta > 0 ? "+" : ""}${salesMoney(change?.delta || 0)}`}
              hint={
                change?.deltaPct != null
                  ? `${change.deltaPct > 0 ? "+" : ""}${change.deltaPct}% vs previous month`
                  : "No previous-month baseline"
              }
            />
          </div>

          <Card className="p-5">
            <h2 id="salesmen" className="scroll-mt-24 text-sm font-semibold text-ink">
              Sales by salesman
            </h2>
            {selected.salesmen.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No salesman totals in {monthTitle(selected.month, selected.year)}.
              </p>
            ) : (
              <ol className="mt-4 divide-y divide-line">
                {selected.salesmen.map((row, index) => {
                  const href = row.salesId
                    ? salesmanBreakdownHref(String(row.salesId), "shmp", {
                        year: selected.year,
                        month: selected.month,
                      })
                    : undefined;
                  const body = (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-sm text-ink">
                          {index + 1}. {row.name}
                        </p>
                      </div>
                      <div className="w-40 shrink-0 text-right">
                        <p className="text-sm font-medium tabular-nums text-ink">
                          {salesMoney(row.delivered)}
                        </p>
                        <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                          <div
                            className="h-1.5 rounded-full bg-ink/75"
                            style={{
                              width: `${Math.max(2, Math.min(100, (row.delivered / salesmanMax) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    </>
                  );
                  return (
                    <li key={row.salesId || `${row.name}-${index}`}>
                      {href ? (
                        <Link
                          href={href}
                          className="flex items-center justify-between gap-3 py-2.5 hover:bg-[#faf8f3]"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="flex items-center justify-between gap-3 py-2.5">
                          {body}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>

          <Card className="p-5">
            <h2 id="products" className="scroll-mt-24 text-sm font-semibold text-ink">
              Top products
            </h2>
            {selected.products.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No product sales in {monthTitle(selected.month, selected.year)}.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="py-2 pr-3">Product</th>
                      <th className="py-2 pr-3">Item code</th>
                      <th className="py-2 pr-3 text-right">Qty</th>
                      <th className="py-2 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {selected.products.map((product, index) => (
                      <tr key={product.productId || `${product.name}-${index}`}>
                        <td className="py-2 pr-3 font-medium">
                          {index + 1}. {product.name}
                        </td>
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
        </div>
      ) : (
        <EmptyState title="No monthly sales yet" />
      )}
    </div>
  );
}
