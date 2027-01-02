"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { getVehicleExpiryAlerts } from "@/lib/api";
import {
  isFreshShmpInventory,
  shmpCategories,
  shmpDashboard,
  shmpInventory,
  type ShmpDashboardSummary,
  type ShmpInventoryProduct,
  type ShmpStaffCounts,
} from "@/lib/shmp-api";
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
import {
  attendanceFilterHref,
  categorySliceTotal,
  shmpInventoryCategoryRows,
  shmpStockSnapshot,
} from "@/lib/shmp-dashboard";
import { wholeCartons } from "@/lib/shmp-orders";
import { type ExpiryAlertRow } from "@/lib/expiry-window";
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
  sharjahVehicleAlerts: ExpiryAlertRow[];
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
    cartonRatioValue: product.cartonRatioValue,
    sellingPrice: product.sellingPrice,
    sellingPriceUnit: product.sellingPriceUnit,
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
  const [summaryPending, setSummaryPending] = useState(false);
  const [kpiPending, setKpiPending] = useState(false);
  const [stockPending, setStockPending] = useState(false);
  const [mulkyaPending, setMulkyaPending] = useState(false);
  const [pickedCategory, setPickedCategory] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const view = live ?? cached;
  const data = view?.data ?? null;
  const hasOwnInventory = view?.hasOwnInventory ?? false;
  const error = view?.error ?? null;
  const kpi = view?.kpi ?? null;
  const kpiError = view?.kpiError ?? null;
  const licenseCount = view?.licenseCount ?? null;
  const approvalCount = view?.approvalCount ?? null;
  const mulkyaAlerts = view?.mulkyaAlerts ?? [];
  const sharjahVehicleAlerts = view?.sharjahVehicleAlerts ?? [];
  const ownProducts = view?.ownProducts ?? [];
  const categoryNames = view?.categoryNames ?? {};
  const stock = view?.stock ?? null;
  const summaryLoading = !data && !error;
  const kpiLoading =
    (kpiPending && !kpi && !kpiError) || (!kpi && !kpiError && !data && !error);
  const stockLoading = stock == null && (stockPending || (!data && !error));
  const mulkyaLoading = mulkyaPending && mulkyaAlerts.length === 0;
  const sharjahVehicleLoading =
    mulkyaPending && sharjahVehicleAlerts.length === 0;
  const refreshing = summaryPending || kpiPending || stockPending || mulkyaPending;

  const reload = () => {
    setEpoch((value) => value + 1);
  };

  useEffect(() => {
    if (!user?.id || !cacheKey) return;
    const record = readDashboardCache<ShmpDashSnapshot>(cacheKey);
    if (
      epoch === 0 &&
      dashboardCacheIsFresh(record) &&
      Array.isArray(record?.data?.sharjahVehicleAlerts)
    ) {
      return;
    }

    const userIdForLoad = user.id;
    const controller = new AbortController();
    let cancelled = false;
    setSummaryPending(true);
    setKpiPending(true);
    setStockPending(true);
    setMulkyaPending(true);

    const next: ShmpDashSnapshot = {
      data: null,
      hasOwnInventory: false,
      kpi: null,
      kpiError: null,
      storeCount: null,
      licenseCount: null,
      approvalCount: null,
      mulkyaAlerts: [],
      sharjahVehicleAlerts: [],
      ownProducts: [],
      categoryNames: {},
      stock: null,
      error: null,
    };

    const publish = (partial: Partial<ShmpDashSnapshot>) => {
      if (cancelled) return;
      Object.assign(next, partial);
      setLive((current) => ({ ...(current ?? next), ...partial }));
    };

    const summaryTask = shmpDashboard({
      signal: controller.signal,
      fresh: epoch > 0,
      lite: true,
    })
      .then((value) => {
        publish({ data: value, error: null });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        publish({
          error: reason instanceof Error ? reason.message : "Failed to load",
        });
      })
      .finally(() => {
        if (!cancelled) setSummaryPending(false);
      });

    const kpiTask = getAdminKpiDashboard(userIdForLoad, {
      companyKey: "shmp",
      fresh: epoch > 0,
    })
      .then((value) => {
        publish({ kpi: value, kpiError: null });
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        publish({
          kpiError: reason instanceof Error ? reason.message : "Failed to load KPIs",
        });
      })
      .finally(() => {
        if (!cancelled) setKpiPending(false);
      });

    const mulkyaTask = getVehicleExpiryAlerts("shmp")
      .then((value) => {
        publish({
          mulkyaAlerts: value.mulkya || [],
          sharjahVehicleAlerts: value.sharjah || [],
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        publish({ mulkyaAlerts: [], sharjahVehicleAlerts: [] });
      })
      .finally(() => {
        if (!cancelled) setMulkyaPending(false);
      });

    const categoryTask = shmpCategories()
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        const names: Record<string, string> = {};
        for (const row of rows) {
          const name = String(row.masterCategoryName || "").trim();
          if (row._id && name) names[String(row._id)] = name;
        }
        publish({ categoryNames: names });
      })
      .catch(() => {
        // Category names are a fallback. Stock rows already carry master names.
      });

    const stockTask = shmpInventory({ ownOnly: "1", view: "stock" }, controller.signal)
      .then((products) => {
        const list = Array.isArray(products) ? products : [];
        const own = list.filter((product) => isFreshShmpInventory(product));
        publish({
          hasOwnInventory: own.length > 0,
          ownProducts: own.map(slimOwnProduct),
          stock: shmpStockSnapshot(own),
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
      })
      .finally(() => {
        if (!cancelled) setStockPending(false);
      });

    void Promise.allSettled([
      summaryTask,
      kpiTask,
      mulkyaTask,
      categoryTask,
      stockTask,
    ]).then(() => {
      if (cancelled) return;
      if ((next.data || next.kpi) && next.stock) writeDashboardCache(cacheKey, next);
      setLive((current) => {
        if (!(next.data || next.kpi)) {
          if (current || cached) return current;
          return next;
        }
        const merged = { ...(current ?? next), ...next };
        if (!next.data && current?.data) merged.data = current.data;
        if (!next.kpi && current?.kpi) {
          merged.kpi = current.kpi;
          merged.kpiError = null;
        }
        if (!next.stock && current?.stock) {
          merged.stock = current.stock;
          merged.ownProducts = current.ownProducts;
          merged.hasOwnInventory = current.hasOwnInventory;
        }
        if (
          current?.categoryNames &&
          Object.keys(current.categoryNames).length > 0 &&
          Object.keys(merged.categoryNames).length === 0
        ) {
          merged.categoryNames = current.categoryNames;
        }
        return merged;
      });
    });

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
        {summaryLoading ? (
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
        {stockLoading ? (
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
          disabled={refreshing}
          onClick={reload}
          className="inline-flex items-center gap-2"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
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
        sharjahVehicleAlerts={sharjahVehicleAlerts}
        sharjahVehicleLoading={sharjahVehicleLoading}
        inventoryValue={stock ? stock.value : null}
        inventoryLoading={stockLoading}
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
