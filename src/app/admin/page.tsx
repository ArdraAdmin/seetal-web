"use client";

import { useEffect, useMemo, useState } from "react";
import { KpiDashboard } from "@/components/KpiDashboard";
import { TaskTodo } from "@/components/TaskTodo";
import { useAuth } from "@/components/AuthProvider";
import { useDubaiNow } from "@/components/StlFeatureUi";
import { getVehicleExpiryAlerts } from "@/lib/api";
import { getStoredAuth } from "@/lib/auth";
import type { ExpiryAlertRow } from "@/lib/expiry-window";
import { opsStatsFromDashboard } from "@/lib/admin-kpi";
import {
  dashboardCacheIsFresh,
  dashboardCacheKey,
  readDashboardCache,
  writeDashboardCache,
} from "@/lib/dashboard-cache";
import { useDashboardCache } from "@/lib/use-dashboard-cache";
import {
  getAdminKpiDashboard,
  type AdminKpiDashboard,
} from "@/lib/stl-features-api";

type StlDashboardSnapshot = {
  kpi: AdminKpiDashboard;
  mulkyaAlerts: ExpiryAlertRow[];
  sharjahVehicleAlerts: ExpiryAlertRow[];
};

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const dubai = useDubaiNow();
  const userId = user?.id || getStoredAuth()?.id || null;
  const cacheKey = userId ? dashboardCacheKey("stl", userId) : null;
  const cached = useDashboardCache<StlDashboardSnapshot>(cacheKey);
  const [live, setLive] = useState<StlDashboardSnapshot | null>(null);
  const [fetching, setFetching] = useState(false);
  const [kpiError, setKpiError] = useState<string | null>(null);
  const [kpiEpoch, setKpiEpoch] = useState(0);
  const view = live ?? cached?.data ?? null;
  const kpi = view?.kpi ?? null;
  const mulkyaAlerts = view?.mulkyaAlerts ?? [];
  const sharjahVehicleAlerts = view?.sharjahVehicleAlerts ?? [];
  const kpiLoading = !kpi && (fetching || !kpiError);
  const stats = useMemo(() => opsStatsFromDashboard(kpi), [kpi]);

  useEffect(() => {
    if (!user?.id || !cacheKey) return;
    const record = readDashboardCache<StlDashboardSnapshot>(cacheKey);
    if (
      kpiEpoch === 0 &&
      dashboardCacheIsFresh(record) &&
      Array.isArray(record?.data?.sharjahVehicleAlerts)
    ) {
      return;
    }

    const userIdForLoad = user.id;
    let cancelled = false;
    setFetching(true);

    void (async () => {
      try {
        const [data, vehicleAlerts] = await Promise.all([
          getAdminKpiDashboard(userIdForLoad, {
            companyKey: "stl",
            fresh: kpiEpoch > 0,
          }),
          getVehicleExpiryAlerts().catch(() => ({
            mulkya: [] as ExpiryAlertRow[],
            sharjah: [] as ExpiryAlertRow[],
          })),
        ]);
        const next = {
          kpi: data,
          mulkyaAlerts: vehicleAlerts.mulkya || [],
          sharjahVehicleAlerts: vehicleAlerts.sharjah || [],
        };
        writeDashboardCache(cacheKey, next);
        if (cancelled) return;
        setLive(next);
        setKpiError(null);
      } catch (e) {
        if (cancelled) return;
        setKpiError(e instanceof Error ? e.message : "Failed to load KPIs");
      } finally {
        if (!cancelled) setFetching(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, cacheKey, kpiEpoch]);

  const refresh = () => setKpiEpoch((n) => n + 1);

  return (
    <div className="space-y-8">
      <KpiDashboard
      dubai={dubai}
      loading={fetching || kpiLoading}
      onRefresh={refresh}
      kpi={kpi}
      kpiError={kpiError}
      onRetryKpi={refresh}
      stats={stats}
      statsError={null}
      onRetryStats={refresh}
      mulkyaAlerts={mulkyaAlerts}
      mulkyaLoading={!view && fetching}
      sharjahVehicleAlerts={sharjahVehicleAlerts}
      sharjahVehicleLoading={!view && fetching}
      beforeInsights={<TaskTodo portal="stl" />}
      />
    </div>
  );
}
