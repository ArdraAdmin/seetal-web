"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { getApprovalQueue, getCompanies, getMulkyaAlerts } from "@/lib/api";
import {
  isFreshShmpInventory,
  shmpCategories,
  shmpDashboard,
  shmpInventory,
  shmpStores,
  type ShmpDashboardSummary,
  type ShmpInventoryProduct,
  type ShmpStaffCounts,
} from "@/lib/shmp-api";
import {
  loadShmpDeliveredSales,
  summarizeShmpDeliveries,
  withShmpDeliveredSales,
} from "@/lib/shmp-delivered-sales";
import { useAuth } from "@/components/AuthProvider";
import { getStoredAuth } from "@/lib/auth";
import {
  dashboardCacheIsFresh,
  dashboardCacheKey,
  readDashboardCache,
  writeDashboardCache,
} from "@/lib/dashboard-cache";
import { useDashboardCache } from "@/lib/use-dashboard-cache";
import { KpiDashboard } from "@/components/KpiDashboard";
import { TaskTodo } from "@/components/TaskTodo";
import { SecondaryButton } from "@/components/ui";
import { portalFieldVisible } from "@/lib/custom-users";
import { shmpCatalogueParams } from "@/app/shmp/inventory/catalogue-load";
import {
  attendanceFilterHref,
  categorySliceTotal,
  shmpInventoryCategoryRows,
  shmpStockSnapshot,
} from "@/lib/shmp-dashboard";
import { wholeCartons } from "@/lib/shmp-orders";
import { resolveSalesCompanyByKey } from "@/lib/sales-selected-company";
import { countPendingForCompany } from "@/lib/approval-count";
import {
  EXPIRY_ALERT_DAYS,
  isExpiringWithinDays,
  type ExpiryAlertRow,
} from "@/lib/expiry-window";
import { opsStatsFromDashboard } from "@/lib/admin-kpi";
import {
  getAdminKpiDashboard,
  type AdminKpiDashboard,
} from "@/lib/stl-features-api";

const emptyStaff: ShmpStaffCounts = {
  present: 0,
  absent: 0,
  leave: 0,
  holiday: 0,
  half_day: 0,
};

const PIE_COLORS = [
  "#0e3a32",
  "#f7a51c",
  "#2a6f62",
  "#c9840f",
  "#6b8f88",
  "#d4a24a",
  "#1a4d44",
  "#e8c27a",
];

type CategorySlice = {
  key: string;
  label: string;
  value: number;
  color: string;
};

type ShmpDashSnapshot = {
  data: ShmpDashboardSummary | null;
  hasOwnInventory: boolean;
  kpi: AdminKpiDashboard | null;
  kpiError: string | null;
  storeCount: number | null;
  licenseCount: number | null;
  approvalCount: number | null;
  mulkyaAlerts: ExpiryAlertRow[];
  ownProducts: ShmpInventoryProduct[];
  categoryNames: Record<string, string>;
  stock: { skus: number; value: number } | null;
  error: string | null;
};

function slimOwnProduct(product: ShmpInventoryProduct): ShmpInventoryProduct {
  const extra = product as ShmpInventoryProduct & {
    masterCategoryName?: string;
    categoryName?: string;
  };
  return {
    _id: product._id,
    itemRef: product.itemRef,
    itemCode: product.itemCode,
    itemName: product.itemName,
    ratio: product.ratio,
    sellingPrice: product.sellingPrice,
    shmpCategoryId: product.shmpCategoryId,
    shmpMasterCategory: product.shmpMasterCategory,
    shmpSubCategory: product.shmpSubCategory,
    masterCategoryId: product.masterCategoryId,
    category: product.category,
    source: product.source,
    ownInventory: product.ownInventory,
    inQty: product.inQty
      ? {
          amountInCartons: product.inQty.amountInCartons,
          amountInUnits: product.inQty.amountInUnits,
        }
      : undefined,
    ...(extra.masterCategoryName
      ? { masterCategoryName: extra.masterCategoryName }
      : {}),
    ...(extra.categoryName ? { categoryName: extra.categoryName } : {}),
  } as ShmpInventoryProduct;
}

export default function ShmpDashboardPage() {
  const { user } = useAuth();
  const show = (fieldId: string) =>
    portalFieldVisible(user?.customAccess, "shmp", "dashboard", fieldId);
  const userId = user?.id || getStoredAuth()?.id || null;
  const cacheKey = userId ? dashboardCacheKey("shmp", userId) : null;
  const cached = useDashboardCache<ShmpDashSnapshot>(cacheKey)?.data ?? null;
  const [live, setLive] = useState<ShmpDashSnapshot | null>(null);
  const [fetching, setFetching] = useState(false);
  const [pickedCategory, setPickedCategory] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const view = live ?? cached;
  const data = view?.data ?? null;
  const hasOwnInventory = view?.hasOwnInventory ?? false;
  const error = view?.error ?? null;
  const kpi = view?.kpi ?? null;
  const kpiError = view?.kpiError ?? null;
  const storeCount = view?.storeCount ?? null;
  const licenseCount = view?.licenseCount ?? null;
  const approvalCount = view?.approvalCount ?? null;
  const mulkyaAlerts = view?.mulkyaAlerts ?? [];
  const ownProducts = view?.ownProducts ?? [];
  const categoryNames = view?.categoryNames ?? {};
  const stock = view?.stock ?? null;
  const loading = fetching || (!data && !error);
  const kpiLoading = fetching || (!kpi && !kpiError && !data);
  const mulkyaLoading = fetching && mulkyaAlerts.length === 0 && !data;

  const reload = () => {
    setFetching(true);
    setEpoch((value) => value + 1);
  };

  useEffect(() => {
    if (!user?.id || !cacheKey) return;
    const record = readDashboardCache<ShmpDashSnapshot>(cacheKey);
    if (epoch === 0 && dashboardCacheIsFresh(record)) return;

    const userIdForLoad = user.id;
    const controller = new AbortController();
    let cancelled = false;
    setFetching(true);

    void (async () => {
      const [summaryResult, companiesResult, storesResult, kpiResult, mulkyaResult, approvalsResult, deliveredResult, categoriesResult] =
        await Promise.allSettled([
          shmpDashboard({ signal: controller.signal, fresh: epoch > 0 }),
          getCompanies(),
          shmpStores(),
          getAdminKpiDashboard(userIdForLoad, { companyKey: "shmp", fresh: epoch > 0 }),
          getMulkyaAlerts("shmp"),
          getApprovalQueue(),
          loadShmpDeliveredSales(),
          shmpCategories(),
        ]);
      if (cancelled) return;

      const companies =
        companiesResult.status === "fulfilled" && Array.isArray(companiesResult.value)
          ? companiesResult.value
          : [];
      const companyId = resolveSalesCompanyByKey("shmp", companies)?.id || "";
      let products: Awaited<ReturnType<typeof shmpInventory>> = [];
      let productsOk = false;
      try {
        products = await shmpInventory(
          shmpCatalogueParams("", companyId),
          controller.signal,
        );
        productsOk = true;
      } catch {
        productsOk = false;
      }
      if (cancelled) return;

      const next: ShmpDashSnapshot = {
        data: null,
        hasOwnInventory: false,
        kpi: null,
        kpiError: null,
        storeCount: null,
        licenseCount: null,
        approvalCount: null,
        mulkyaAlerts: [],
        ownProducts: [],
        categoryNames: {},
        stock: null,
        error: null,
      };

      if (summaryResult.status === "fulfilled") {
        next.data = summaryResult.value;
      } else {
        const reason = summaryResult.reason;
        next.error =
          reason instanceof Error ? reason.message : "Failed to load";
      }

      if (categoriesResult.status === "fulfilled" && Array.isArray(categoriesResult.value)) {
        const names: Record<string, string> = {};
        for (const row of categoriesResult.value) {
          const name = String(row.masterCategoryName || "").trim();
          if (row._id && name) names[String(row._id)] = name;
        }
        next.categoryNames = names;
      }

      if (productsOk) {
        const list = Array.isArray(products) ? products : [];
        const own = list.filter((product) => isFreshShmpInventory(product));
        next.hasOwnInventory = own.length > 0;
        next.ownProducts = own.map(slimOwnProduct);
        next.stock = shmpStockSnapshot(own);
      }

      if (storesResult.status === "fulfilled") {
        const rows = Array.isArray(storesResult.value) ? storesResult.value : [];
        next.storeCount = rows.length;
        next.licenseCount = rows.filter((store) =>
          isExpiringWithinDays(store.tradeLicenseExpiry, EXPIRY_ALERT_DAYS),
        ).length;
      }

      if (mulkyaResult.status === "fulfilled") {
        next.mulkyaAlerts = mulkyaResult.value.vehicles || [];
      }

      const shmpCompanyId = resolveSalesCompanyByKey("shmp", companies)?.id || "";
      if (approvalsResult.status === "fulfilled" && shmpCompanyId) {
        next.approvalCount = countPendingForCompany(
          approvalsResult.value,
          shmpCompanyId,
        );
      } else if (approvalsResult.status === "fulfilled") {
        next.approvalCount = 0;
      }

      if (kpiResult.status === "fulfilled") {
        const delivered =
          deliveredResult.status === "fulfilled"
            ? deliveredResult.value
            : summarizeShmpDeliveries([], []);
        next.kpi = withShmpDeliveredSales(kpiResult.value, delivered);
      } else {
        const reason = kpiResult.reason;
        next.kpiError =
          reason instanceof Error ? reason.message : "Failed to load KPIs";
      }

      if (next.data) writeDashboardCache(cacheKey, next);
      if (cancelled) return;
      setLive((current) => {
        if (next.data || next.kpi) return next;
        if (current || cached) return current;
        return next;
      });
      setFetching(false);
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [user?.id, cacheKey, epoch]);

  const staffToday = data?.staffToday || emptyStaff;
  const byCat = useMemo(() => {
    const rows = shmpInventoryCategoryRows(ownProducts, { byId: categoryNames });
    return rows.map((row, i) => ({
      ...row,
      color: PIE_COLORS[i % PIE_COLORS.length],
    }));
  }, [ownProducts, categoryNames]);
  const activeCategory =
    byCat.find((row) => row.key === pickedCategory) || byCat[0] || null;
  const inventoryByCategory = categorySliceTotal(byCat);
  const attentionStats = {
    ...opsStatsFromDashboard(kpi),
    ...(licenseCount != null ? { expiredTradeLicenses: licenseCount } : {}),
    ...(approvalCount != null ? { pendingApprovals: approvalCount } : {}),
  };
  const onHoliday = (staffToday.leave || 0) + (staffToday.holiday || 0);
  const rangeLabel =
    data?.from && data?.to
      ? `${formatDate(data.from)} – ${formatDate(data.to)}`
      : null;

  const showToday =
    show("present") ||
    show("absent") ||
    show("holiday") ||
    show("ready-cartons");
  const today =
    error && !data ? null : showToday ? (
      <section className="space-y-3">
        <DashLabel>Today</DashLabel>
        {loading && !data ? (
          <p className="text-sm text-slate-500">Loading factory totals…</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {show("present") ? (
              <Metric
                label="Present today"
                value={String(staffToday.present || 0)}
                href={attendanceFilterHref("present")}
              />
            ) : null}
            {show("absent") ? (
              <Metric
                label="Absent today"
                value={String(staffToday.absent || 0)}
                href={attendanceFilterHref("absent")}
              />
            ) : null}
            {show("holiday") ? (
              <Metric
                label="On holiday today"
                value={String(onHoliday)}
                href={attendanceFilterHref("leave")}
              />
            ) : null}
            {show("ready-cartons") ? (
              <Metric
                label="Cartons ready for delivery"
                value={String(wholeCartons(Number(data?.totalReadyQty) || 0))}
                href="/shmp/orders?section=ready"
              />
            ) : null}
          </div>
        )}
      </section>
    ) : null;

  const category =
    show("sales-by-category") && !(error && !data) ? (
      <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(14,58,50,0.04)] lg:col-span-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Inventory value by category
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              On-hand value of SHMP production stock. Catalogue items that
              are not SHMP inventory are left out.
            </p>
          </div>
          <p className="text-lg font-semibold text-ink">
            {formatMoney(inventoryByCategory)}
          </p>
        </div>
        {loading && !data ? (
          <p className="mt-4 text-sm text-slate-500">Loading inventory…</p>
        ) : byCat.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            {hasOwnInventory
              ? "SHMP production stock has no on-hand value yet."
              : "No SHMP production inventory yet."}
          </p>
        ) : (
          <>
          <div className="mt-5 grid gap-6 md:grid-cols-[220px_1fr] md:items-center">
            <CategoryPie
              slices={byCat}
              activeKey={activeCategory?.key}
              onSelect={setPickedCategory}
            />
            <ul className="space-y-1">
              {byCat.map((row) => {
                const selected = row.key === activeCategory?.key;
                return (
                  <li key={row.key}>
                    <button
                      type="button"
                      onClick={() => setPickedCategory(row.key)}
                      aria-pressed={selected}
                      className={`flex w-full items-center justify-between gap-4 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-[#faf8f3] ${
                        selected ? "bg-[#f7f5f0]" : ""
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ background: row.color }}
                        />
                        <span className="truncate">{row.label}</span>
                      </span>
                      <span className="shrink-0 font-medium text-ink">
                        {formatMoney(row.value)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          {activeCategory ? (
            <CategoryStock lines={activeCategory.products} label={activeCategory.label} />
          ) : null}
          </>
        )}
      </section>
    ) : null;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            SHMP dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Sales, inventory, stores, and factory totals for SHMP.
            {rangeLabel ? <span> Period: {rangeLabel}.</span> : null}
          </p>
        </div>
        <SecondaryButton
          type="button"
          disabled={loading || kpiLoading}
          onClick={reload}
          className="inline-flex items-center gap-2"
        >
          <RefreshCw
            className={`h-4 w-4 ${loading || kpiLoading ? "animate-spin" : ""}`}
            strokeWidth={1.75}
          />
          Refresh
        </SecondaryButton>
      </header>

      {error ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error}. Factory totals need the SHMP API and an account with{" "}
          <code>environments</code> including <code>shmp</code>.
        </p>
      ) : null}

      <KpiDashboard
        side="shmp"
        showHeader={false}
        loading={kpiLoading}
        onRefresh={reload}
        kpi={kpi}
        kpiError={kpiError}
        onRetryKpi={reload}
        stats={attentionStats}
        statsError={null}
        onRetryStats={reload}
        mulkyaAlerts={mulkyaAlerts}
        mulkyaLoading={mulkyaLoading}
        inventoryValue={stock ? stock.value : null}
        storeCount={storeCount}
        skuCount={stock ? stock.skus : null}
        afterPerformance={today}
        beforeInsights={<TaskTodo portal="shmp" />}
        insightExtra={category}
      />
    </div>
  );
}

function DashLabel({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[11px] font-semibold tracking-[0.16em] text-slate-500 uppercase">
      {children}
    </h2>
  );
}

function CategoryStock({
  lines,
  label,
}: {
  lines: Array<{
    id: string;
    name: string;
    itemCode: string;
    cartons: number;
    units: number;
    value: number;
  }>;
  label: string;
}) {
  return (
    <div className="mt-6 border-t border-line pt-4">
      <h4 className="text-sm font-semibold text-ink">{label}</h4>
      <p className="mt-1 text-sm text-slate-500">
        {lines.length === 1 ? "1 product" : `${lines.length} products`} on hand
        {label === "Uncategorised"
          ? ". These items have stock value and no SHMP category."
          : "."}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs text-slate-500 uppercase">
            <tr>
              <th className="py-2 pr-3">Product</th>
              <th className="py-2 pr-3">Item code</th>
              <th className="py-2 pr-3 text-right">On hand</th>
              <th className="py-2 text-right">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.map((line) => (
              <tr key={line.id}>
                <td className="py-2 pr-3 font-medium">{line.name}</td>
                <td className="py-2 pr-3">{line.itemCode || "—"}</td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {stockLabel(line)}
                </td>
                <td className="py-2 text-right font-medium tabular-nums">
                  {formatMoney(line.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function stockLabel(line: { cartons: number; units: number }) {
  const parts: string[] = [];
  if (line.cartons) parts.push(`${line.cartons} ctn`);
  if (line.units) parts.push(`${line.units} pcs`);
  return parts.join(" · ") || "0";
}

function CategoryPie({
  slices,
  activeKey,
  onSelect,
}: {
  slices: CategorySlice[];
  activeKey?: string;
  onSelect?: (key: string) => void;
}) {
  const total = slices.reduce((sum, row) => sum + row.value, 0);
  if (total <= 0) return null;

  const cx = 110;
  const cy = 110;
  const r = 96;
  const paths = slices.reduce<
    Array<CategorySlice & { start: number; end: number; sweep: number }>
  >((acc, slice) => {
    const start = acc.length ? acc[acc.length - 1].end : 0;
    const sweep = (slice.value / total) * 360;
    acc.push({ ...slice, start, end: start + sweep, sweep });
    return acc;
  }, []);

  return (
    <svg
      viewBox="0 0 220 220"
      className="mx-auto h-52 w-52"
      role="img"
      aria-label="Inventory value by category"
    >
      {paths.length === 1 ? (
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill={paths[0].color}
          className={onSelect ? "cursor-pointer" : undefined}
          onClick={() => onSelect?.(paths[0].key)}
        >
          <title>{paths[0].label}</title>
        </circle>
      ) : (
        paths.map((slice) => (
          <path
            key={slice.key}
            d={describeSlice(cx, cy, r, slice.start, slice.end)}
            fill={slice.color}
            stroke={slice.key === activeKey ? "#ffffff" : "none"}
            strokeWidth={slice.key === activeKey ? 3 : 0}
            className={onSelect ? "cursor-pointer" : undefined}
            onClick={() => onSelect?.(slice.key)}
          >
            <title>{slice.label}</title>
          </path>
        ))
      )}
      <circle cx={cx} cy={cy} r={52} fill="white" />
      <text
        x={cx}
        y={cy - 2}
        textAnchor="middle"
        className="fill-ink"
        fontSize="12"
        fontWeight="700"
      >
        {slices.length}
      </text>
      <text
        x={cx}
        y={cy + 16}
        textAnchor="middle"
        className="fill-slate-500"
        fontSize="10"
      >
        categories
      </text>
    </svg>
  );
}

function describeSlice(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
) {
  const start = polar(cx, cy, r, endAngle);
  const end = polar(cx, cy, r, startAngle);
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${start[0]} ${start[1]} A ${r} ${r} 0 ${large} 0 ${end[0]} ${end[1]} Z`;
}

function polar(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function Metric({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="block rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(14,58,50,0.04)] transition hover:border-brand/40 hover:bg-[#faf8f3]"
    >
      <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
        {label}
      </p>
      <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight text-ink">
        {value}
      </p>
    </Link>
  );
}

function formatMoney(n: number) {
  return `AED ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function formatDate(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
