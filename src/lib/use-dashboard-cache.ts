"use client";

import { useSyncExternalStore } from "react";
import { readDashboardCache, type DashboardCacheRecord } from "./dashboard-cache";

function emptySubscribe() {
  return () => {};
}

export function useDashboardCache<T>(key: string | null): DashboardCacheRecord<T> | null {
  return useSyncExternalStore(
    emptySubscribe,
    () => readDashboardCache<T>(key),
    () => null,
  );
}
