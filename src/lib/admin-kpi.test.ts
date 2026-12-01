import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dashboardCardsForSide,
  dashboardInventoryHref,
  dashboardStoresHref,
  monthlySalesHref,
  opsStatsFromDashboard,
  salesmanBreakdownHref,
  stlDashboardUsers,
} from "./admin-kpi.ts";
import type { AdminKpiDashboard } from "./stl-features-api.ts";

function kpi(
  overrides: Partial<AdminKpiDashboard> = {},
): AdminKpiDashboard {
  return {
    now: { date: "2026-10-28", time: "12:00:00", timezone: "Asia/Dubai" },
    companyKey: "stl",
    companyId: "c1",
    topSalesman: null,
    topProducts: [],
    salesmanGraph: [],
    monthlySales: {
      current: { year: 2026, month: 10, total: 0 },
      previous: { year: 2026, month: 9, total: 0 },
      delta: 0,
      deltaPct: null,
    },
    users: {
      total: 40,
      salesmen: 20,
      warehouse: 12,
      admins: 6,
      supervisors: 2,
    },
    inventoryValue: 0,
    salesLost: { totalLost: 0, lineCount: 0, year: 2026, month: 10 },
    visaExpiry: { count: 0, employees: [], users: [] },
    counts: {
      stores: 1800,
      expiredTradeLicenses: 9,
      pendingApprovals: 4,
      inventorySkus: 3200,
    },
    ...overrides,
  };
}

describe("stlDashboardUsers", () => {
  it("drops SHMP supervisors from the STL user total", () => {
    assert.deepEqual(stlDashboardUsers(kpi().users), {
      total: 38,
      salesmen: 20,
      warehouse: 12,
      admins: 6,
      supervisors: 0,
    });
  });

  it("counts only the portal admins returned by the API", () => {
    assert.deepEqual(
      stlDashboardUsers({
        total: 48,
        salesmen: 19,
        warehouse: 19,
        admins: 2,
        supervisors: 2,
      }),
      {
        total: 40,
        salesmen: 19,
        warehouse: 19,
        admins: 2,
        supervisors: 0,
      },
    );
  });
});

describe("opsStatsFromDashboard", () => {
  it("maps dashboard counts so the homepage does not fetch full lists", () => {
    assert.deepEqual(opsStatsFromDashboard(kpi()), {
      totalUsers: 40,
      totalSalesman: 20,
      totalWarehouseUsers: 12,
      totalStores: 1800,
      expiredTradeLicenses: 9,
      pendingApprovals: 4,
      totalInventory: 3200,
    });
  });

  it("builds dashboard drill-down hrefs", () => {
    assert.equal(monthlySalesHref("stl"), "/admin/monthly-sales?company=stl");
    assert.equal(monthlySalesHref("shmp"), "/shmp/monthly-sales");
    assert.equal(
      monthlySalesHref("shmp", { year: 2026, month: 11 }),
      "/shmp/monthly-sales?year=2026&month=11",
    );
    assert.equal(
      salesmanBreakdownHref("abc 1", "shmp"),
      "/shmp/salesmen/abc%201",
    );
    assert.equal(
      salesmanBreakdownHref("abc 1", "shmp", { year: 2026, month: 11 }),
      "/shmp/salesmen/abc%201?year=2026&month=11",
    );
    assert.equal(
      salesmanBreakdownHref("abc 1", "stl"),
      "/admin/salesmen/abc%201?company=stl",
    );
    assert.equal(dashboardStoresHref("stl"), "/admin/stores");
    assert.equal(dashboardStoresHref("shmp"), "/shmp/stores");
    assert.equal(dashboardInventoryHref("stl"), "/admin/inventory");
    assert.equal(dashboardInventoryHref("shmp"), "/shmp/inventory");
  });

  it("leaves ops tiles empty when the API has not sent counts yet", () => {
    const withoutCounts = kpi();
    delete withoutCounts.counts;
    assert.deepEqual(opsStatsFromDashboard(withoutCounts), {
      totalUsers: 40,
      totalSalesman: 20,
      totalWarehouseUsers: 12,
    });
    assert.deepEqual(opsStatsFromDashboard(null), {});
  });
});

describe("dashboardCardsForSide", () => {
  it("keeps STL fleet and portal cards, with no company switcher data", () => {
    const cards = dashboardCardsForSide("stl");
    assert.equal(cards.thisMonth, true);
    assert.equal(cards.inventoryValue, true);
    assert.equal(cards.topSalesman, true);
    assert.equal(cards.salesLost, true);
    assert.equal(cards.attention, true);
    assert.equal(cards.users, true);
    assert.equal(cards.stores, true);
    assert.equal(cards.warehouseUsers, true);
    assert.equal(cards.inventorySkus, true);
    assert.equal(cards.monthlySales, true);
    assert.equal(cards.userMix, true);
    assert.equal(cards.topProducts, true);
    assert.equal(cards.salesBySalesman, true);
  });

  it("shows SHMP sales, inventory, stores, expiry alerts, and insights", () => {
    const cards = dashboardCardsForSide("shmp");
    assert.equal(cards.thisMonth, true);
    assert.equal(cards.inventoryValue, true);
    assert.equal(cards.topSalesman, true);
    assert.equal(cards.stores, true);
    assert.equal(cards.inventorySkus, true);
    assert.equal(cards.monthlySales, true);
    assert.equal(cards.topProducts, true);
    assert.equal(cards.salesBySalesman, true);
    assert.equal(cards.salesLost, false);
    assert.equal(cards.attention, true);
    assert.equal(cards.users, false);
    assert.equal(cards.warehouseUsers, false);
    assert.equal(cards.userMix, false);
  });
});
