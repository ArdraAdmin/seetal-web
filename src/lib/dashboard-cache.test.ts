import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  dashboardCacheIsFresh,
  dashboardCacheKey,
  invalidateDashboardCache,
  readDashboardCache,
  resetDashboardCache,
  writeDashboardCache,
} from "./dashboard-cache.ts";

function memoryStorage() {
  const bag = new Map<string, string>();
  return {
    get length() {
      return bag.size;
    },
    key: (index: number) => [...bag.keys()][index] ?? null,
    getItem: (key: string) => bag.get(key) ?? null,
    setItem: (key: string, value: string) => {
      bag.set(key, value);
    },
    removeItem: (key: string) => {
      bag.delete(key);
    },
  };
}

describe("dashboard cache", () => {
  beforeEach(() => {
    resetDashboardCache();
  });

  it("keeps one snapshot per person and side", () => {
    const storage = memoryStorage();
    const key = dashboardCacheKey("stl", "admin-1");
    const saved = writeDashboardCache(key, { total: 12 }, storage, Date.UTC(2026, 11, 4, 8));
    assert.equal(saved.day, "2026-12-04");
    assert.deepEqual(readDashboardCache(key, storage)?.data, { total: 12 });
    assert.equal(dashboardCacheIsFresh(saved, "2026-12-04"), true);
    assert.equal(dashboardCacheIsFresh(saved, "2026-12-05"), false);
  });

  it("reads a snapshot back after the in-memory copy is cleared", () => {
    const storage = memoryStorage();
    const key = dashboardCacheKey("shmp", "admin-1");
    writeDashboardCache(key, { ready: 4 }, storage, Date.UTC(2026, 11, 4, 8));
    resetDashboardCache();
    assert.deepEqual(readDashboardCache(key, storage)?.data, { ready: 4 });
  });

  it("ignores a broken snapshot", () => {
    const storage = memoryStorage();
    storage.setItem(dashboardCacheKey("stl", "admin-1"), "{");
    assert.equal(readDashboardCache(dashboardCacheKey("stl", "admin-1"), storage), null);
  });

  it("clears saved snapshots so vehicle expiry counts reload", () => {
    const storage = memoryStorage();
    const key = dashboardCacheKey("shmp", "admin-1");
    writeDashboardCache(key, { sharjahVehicleAlerts: [] }, storage, Date.UTC(2026, 11, 4, 8));
    storage.setItem("unrelated", "keep");
    invalidateDashboardCache(storage);
    assert.equal(readDashboardCache(key, storage), null);
    assert.equal(storage.getItem("unrelated"), "keep");
  });

  it("keeps the memory copy when the browser refuses to store it", () => {
    const key = dashboardCacheKey("shmp", "admin-1");
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    };
    writeDashboardCache(key, { ready: 1 }, storage, Date.UTC(2026, 11, 4, 8));
    assert.deepEqual(readDashboardCache(key, storage)?.data, { ready: 1 });
  });
});
