import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isSalesExtraModulePath,
  salesCanOpenAdminPath,
  salesCanReviewApprovals,
  salesFieldOn,
  salesHasExtraModule,
  salesModuleIds,
  sanitizeSalesExtraModules,
} from "./sales-extra-modules.ts";

describe("sales extra modules", () => {
  it("keeps selling modules and their sub-sections", () => {
    assert.deepEqual(
      sanitizeSalesExtraModules([
        "stores",
        "dashboard",
        "dashboard:this-month",
        "approvals",
        "approvals:approve",
        "settings",
        "not-a-module",
        "dashboard:secret",
      ]),
      ["stores", "dashboard", "approvals", "settings", "dashboard:this-month", "approvals:approve"],
    );
    assert.deepEqual(sanitizeSalesExtraModules(undefined), []);
    assert.deepEqual(
      sanitizeSalesExtraModules(["dashboard", "dashboard:vehicle-sharjah"]),
      ["dashboard", "dashboard:sharjah"],
    );
  });

  it("drops a sub-section when its module is off", () => {
    assert.deepEqual(sanitizeSalesExtraModules(["hr:salary"]), []);
  });

  it("treats a module with no sub-section list as fully on", () => {
    assert.equal(salesHasExtraModule({ extraModules: ["approvals"] }, "approvals"), true);
    assert.equal(salesFieldOn(["approvals"], "approvals", "approve-stores"), true);
    assert.equal(salesFieldOn(["approvals"], "approvals", "approve-orders"), true);
    assert.equal(salesFieldOn(["approvals", "approvals:approve"], "approvals", "approve-orders"), true);
    assert.equal(
      salesFieldOn(["approvals", "approvals:approve-stores"], "approvals", "approve-orders"),
      false,
    );
    assert.equal(salesFieldOn(["approvals", "approvals:__none__"], "approvals", "approve-stores"), false);
    assert.equal(salesCanReviewApprovals({ role: "Admin" }), true);
    assert.equal(
      salesCanReviewApprovals({ role: "Sales", extraModules: ["approvals"] }),
      true,
    );
    assert.equal(
      salesCanReviewApprovals({
        role: "Sales",
        extraModules: ["approvals", "approvals:__none__"],
      }),
      false,
    );
    assert.equal(salesCanReviewApprovals({ role: "Sales", extraModules: [] }), false);
  });

  it("opens only the admin pages for granted modules", () => {
    const modules = salesModuleIds(["stores", "inventory", "inventory:quantity"]);
    assert.equal(salesCanOpenAdminPath(modules, "/admin/stores"), true);
    assert.equal(salesCanOpenAdminPath(modules, "/admin/stores/abc"), true);
    assert.equal(salesCanOpenAdminPath(modules, "/admin/inventory"), true);
    assert.equal(salesCanOpenAdminPath(modules, "/admin/hr"), false);
    assert.equal(salesCanOpenAdminPath(["dashboard"], "/admin"), true);
    assert.equal(salesCanOpenAdminPath(["dashboard"], "/admin/stores"), false);
    assert.equal(isSalesExtraModulePath("/sales/approvals/abc"), true);
  });
});
