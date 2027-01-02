import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canDownloadShmpInvoice,
  canEditShmpOrder,
  canRmStockIn,
  canRmStockOut,
  canSeeBiometricDevices,
  canSeeShmpOrderValue,
  canUpdateHrShift,
  canViewRmStore,
  catalogItemAllowed,
  grantWhenEnabled,
  permissionsForEditor,
  productionOrderAllowed,
  sanitizeShmpPermissions,
  sessionCustomAccess,
  shmpActionOn,
  shmpFieldOn,
  shmpModuleAllowed,
  shmpRecordAllowed,
} from "./shmp-permissions.ts";

const legacy = {
  companies: ["shmp"],
  modules: { shmp: ["dashboard", "hr", "hr:salary", "inventory"] },
};

describe("SHMP permission grants", () => {
  it("keeps full access for accounts that have not been saved with explicit grants", () => {
    assert.equal(shmpModuleAllowed(legacy, "payroll"), true);
    assert.equal(shmpModuleAllowed(legacy, "categories"), true);
    assert.equal(shmpModuleAllowed(legacy, "approvals"), true);
    assert.equal(shmpActionOn(legacy, "stores", "block"), false);
    assert.equal(shmpActionOn(legacy, "hr", "delete"), true);
    assert.equal(shmpFieldOn(legacy, "hr", "basicSalary"), true);
    assert.equal(shmpFieldOn(legacy, "hr", "passportNumber"), false);
    assert.equal(shmpFieldOn(legacy, "hr", "email"), true);
    assert.equal(shmpRecordAllowed(legacy, "hr", "users", "person-1"), true);
  });

  it("does not grant payroll when salary was turned off on an older account", () => {
    const limited = {
      companies: ["shmp"],
      modules: { shmp: ["hr", "hr:passport"] },
    };
    assert.equal(shmpModuleAllowed(limited, "payroll"), false);
    assert.equal(shmpFieldOn(limited, "hr", "basicSalary"), false);
    assert.equal(shmpFieldOn(limited, "hr", "passportNumber"), true);
    assert.equal(shmpFieldOn(limited, "hr", "email"), true);
  });

  it("treats explicit actions, fields, and records independently", () => {
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        hr: {
          actions: { create: false, read: true, update: false, delete: true },
          fields: { email: true, basicSalary: false },
          users: { mode: "selected", ids: ["a"] },
        },
        approvals: { read: true, approve: false },
        stores: { actions: { read: true }, block: false, fields: { storeName: true } },
        catalog: {
          actions: { read: true },
          items: { mode: "selected", ids: ["item-1", "item-2"] },
          uploadImages: false,
        },
        inventory: {
          actions: { read: true },
          items: { mode: "selected", ids: ["item-2"] },
          fields: { sellingPrice: true },
        },
        production: {
          orders: { mode: "stores", ids: ["store-1"] },
          logs: false,
          cards: { "today-cartons": true, "today-value": false },
        },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    const access = {
      companies: ["shmp"],
      modules: {
        shmp: ["hr", "approvals", "stores", "catalog", "inventory", "production"],
      },
      explicit: true,
      permissions: saved.permissions,
    };
    assert.equal(shmpActionOn(access, "hr", "read"), true);
    assert.equal(shmpActionOn(access, "hr", "create"), false);
    assert.equal(shmpActionOn(access, "hr", "delete"), true);
    assert.equal(shmpActionOn(access, "approvals", "approve"), false);
    assert.equal(shmpActionOn(access, "stores", "block"), false);
    assert.equal(shmpActionOn(access, "catalog", "uploadImages"), false);
    assert.equal(shmpFieldOn(access, "hr", "email"), true);
    assert.equal(shmpFieldOn(access, "hr", "basicSalary"), false);
    assert.equal(shmpFieldOn(access, "hr", "salary"), false);
    assert.equal(shmpRecordAllowed(access, "hr", "users", "a"), true);
    assert.equal(shmpRecordAllowed(access, "hr", "users", "b"), false);
    assert.equal(catalogItemAllowed(access, "item-1"), false);
    assert.equal(catalogItemAllowed(access, "item-2"), true);
    assert.equal(shmpFieldOn(access, "production", "today-cartons"), true);
    assert.equal(shmpFieldOn(access, "production", "today-value"), false);
    assert.equal(shmpActionOn(access, "production", "logs"), false);
    assert.equal(productionOrderAllowed(access, { _id: "order-1", store: "store-1" }), true);
    assert.equal(productionOrderAllowed(access, { _id: "order-2", store: "store-2" }), false);
    assert.equal(shmpModuleAllowed(access, "payroll"), false);
  });

  it("starts a newly enabled module with read on and other actions off", () => {
    const hr = grantWhenEnabled("hr");
    assert.equal("actions" in hr && hr.actions.read, true);
    assert.equal("actions" in hr && hr.actions.create, false);
    assert.equal("updateShift" in hr && hr.updateShift, false);
    const attendance = grantWhenEnabled("attendance");
    assert.equal("devices" in attendance && attendance.devices, false);
    const approvals = grantWhenEnabled("approvals");
    assert.equal("approveStores" in approvals && approvals.approveStores, false);
    assert.equal("approveOrders" in approvals && approvals.approveOrders, false);
    assert.equal("read" in approvals && approvals.read, true);
  });

  it("defaults orders value and edit off when the module is newly enabled", () => {
    const orders = grantWhenEnabled("orders");
    assert.equal("edit" in orders && orders.edit, false);
    assert.equal("downloadInvoice" in orders && orders.downloadInvoice, false);
    assert.equal(
      "fields" in orders && orders.fields.showOrderValue,
      false,
    );
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        orders: { fields: { showOrderValue: true }, edit: true },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    const access = {
      companies: ["shmp"],
      modules: { shmp: ["orders"] },
      explicit: true,
      permissions: saved.permissions,
    };
    assert.equal(shmpFieldOn(access, "orders", "showOrderValue"), true);
    assert.equal(shmpActionOn(access, "orders", "edit"), true);
    assert.equal(shmpActionOn(access, "orders", "downloadInvoice"), false);
    assert.equal(canSeeShmpOrderValue({ role: "Admin" }), true);
    assert.equal(canEditShmpOrder({ role: "Admin" }), true);
    assert.equal(
      canSeeShmpOrderValue({ role: "User", customAccess: access }),
      true,
    );
    assert.equal(
      canEditShmpOrder({
        role: "User",
        customAccess: {
          ...access,
          permissions: {
            version: 1 as const,
            shmp: { orders: { fields: { showOrderValue: false }, edit: false } },
          },
        },
      }),
      false,
    );
    // Custom users keep role Admin; toggles still apply.
    assert.equal(
      canSeeShmpOrderValue({
        role: "Admin",
        customAccess: {
          ...access,
          permissions: {
            version: 1 as const,
            shmp: {
              orders: { fields: { showOrderValue: false }, edit: true },
            },
          },
        },
      }),
      false,
    );
    assert.equal(
      canEditShmpOrder({
        role: "Admin",
        customAccess: {
          ...access,
          permissions: {
            version: 1 as const,
            shmp: {
              orders: { fields: { showOrderValue: true }, edit: false },
            },
          },
        },
      }),
      false,
    );
    assert.equal(
      canEditShmpOrder({
        role: "Admin",
        customAccess: {
          ...access,
          permissions: {
            version: 1 as const,
            shmp: {
              orders: { fields: { showOrderValue: false }, edit: true },
            },
          },
        },
      }),
      true,
    );
    assert.equal(canDownloadShmpInvoice({ role: "Admin" }), true);
    assert.equal(
      canDownloadShmpInvoice({
        role: "Admin",
        customAccess: access,
      }),
      false,
    );
    const withDownload = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        orders: {
          fields: { showOrderValue: false },
          edit: false,
          downloadInvoice: true,
        },
      },
    });
    assert.equal(withDownload.ok, true);
    if (!withDownload.ok) return;
    assert.equal(withDownload.permissions.shmp.orders?.downloadInvoice, true);
    assert.equal(
      canDownloadShmpInvoice({
        role: "User",
        customAccess: {
          companies: ["shmp"],
          modules: { shmp: ["orders"] },
          explicit: true,
          permissions: withDownload.permissions,
        },
      }),
      true,
    );
  });

  it("lets production assign every worker until a user list is saved", () => {
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        production: {
          orders: { mode: "all" },
          logs: false,
          cards: { "today-cartons": true },
        },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.permissions.shmp.production?.users.mode, "all");

    const limited = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        production: {
          orders: { mode: "all" },
          logs: false,
          cards: {},
          users: { mode: "selected", ids: ["worker-1", "worker-1"] },
        },
      },
    });
    assert.equal(limited.ok, true);
    if (!limited.ok) return;
    assert.deepEqual(limited.permissions.shmp.production?.users, {
      mode: "selected",
      ids: ["worker-1"],
    });
    const access = {
      companies: ["shmp"],
      modules: { shmp: ["production"] },
      explicit: true,
      permissions: limited.permissions,
    };
    assert.equal(shmpRecordAllowed(access, "production", "users", "worker-1"), true);
    assert.equal(shmpRecordAllowed(access, "production", "users", "worker-2"), false);
    const cookie = sessionCustomAccess(access);
    assert.deepEqual(cookie.permissions?.shmp.production?.users, {
      mode: "selected",
      ids: [],
    });

    const older = {
      companies: ["shmp"],
      modules: { shmp: ["production"] },
      explicit: true,
      permissions: {
        version: 1 as const,
        shmp: {
          production: {
            orders: { mode: "all" as const },
            logs: false,
            cards: { "today-cartons": true },
            users: undefined as unknown as { mode: "all" },
          },
        },
      },
    };
    assert.equal(shmpRecordAllowed(older, "production", "users", "worker-2"), true);
    assert.equal(permissionsForEditor(older).shmp.production?.users.mode, "all");
    const enabled = grantWhenEnabled("production");
    assert.equal("users" in enabled && enabled.users.mode, "all");
  });

  it("shows an older account as fully enabled until it is saved", () => {
    const draft = permissionsForEditor(legacy);
    assert.equal(draft.shmp.hr?.actions.delete, true);
    assert.equal(draft.shmp.payroll?.edit, true);
    assert.equal(draft.shmp.categories?.actions.read, true);
  });

  it("keeps drivers and vehicles open until a grant is saved", () => {
    const open = {
      companies: ["shmp"],
      modules: { shmp: ["drivers-vehicles"] },
    };
    assert.equal(shmpActionOn(open, "drivers-vehicles", "delete"), true);
    assert.equal(shmpRecordAllowed(open, "drivers-vehicles", "drivers", "d1"), true);
    const fresh = grantWhenEnabled("drivers-vehicles");
    assert.equal("actions" in fresh && fresh.actions.read, true);
    assert.equal("actions" in fresh && fresh.actions.create, false);

    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        "drivers-vehicles": {
          actions: { read: true, update: true },
          drivers: { mode: "selected", ids: ["d1", "d1"] },
          vehicles: { mode: "selected", ids: ["v9"] },
        },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    const access = {
      companies: ["shmp"],
      modules: { shmp: ["drivers-vehicles"] },
      explicit: true,
      permissions: saved.permissions,
    };
    assert.equal(shmpActionOn(access, "drivers-vehicles", "create"), false);
    assert.equal(shmpActionOn(access, "drivers-vehicles", "update"), true);
    assert.equal(shmpRecordAllowed(access, "drivers-vehicles", "drivers", "d1"), true);
    assert.equal(shmpRecordAllowed(access, "drivers-vehicles", "drivers", "d2"), false);
    assert.equal(shmpRecordAllowed(access, "drivers-vehicles", "vehicles", "v1"), false);
    const cookie = sessionCustomAccess(access);
    assert.deepEqual(cookie.permissions?.shmp["drivers-vehicles"]?.drivers, {
      mode: "selected",
      ids: [],
    });
    assert.deepEqual(cookie.permissions?.shmp["drivers-vehicles"]?.vehicles.ids, []);

    const older = {
      companies: ["shmp"],
      modules: { shmp: ["drivers-vehicles"] },
      explicit: true,
      permissions: { version: 1 as const, shmp: {} },
    };
    assert.equal(shmpActionOn(older, "drivers-vehicles", "delete"), true);
    assert.equal(permissionsForEditor(older).shmp["drivers-vehicles"]?.actions.delete, true);
  });

  it("keeps RM view on and stock movements off until they are granted", () => {
    const fresh = grantWhenEnabled("rm");
    assert.equal("view" in fresh && fresh.view, true);
    assert.equal("stockIn" in fresh && fresh.stockIn, false);
    assert.equal("stockOut" in fresh && fresh.stockOut, false);
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        rm: { view: true, stockIn: true, stockOut: false },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    const access = {
      companies: ["shmp"],
      modules: { shmp: ["rm"] },
      explicit: true,
      permissions: saved.permissions,
    };
    assert.equal(shmpActionOn(access, "rm", "view"), true);
    assert.equal(shmpActionOn(access, "rm", "stockIn"), true);
    assert.equal(shmpActionOn(access, "rm", "stockOut"), false);
    assert.equal(canViewRmStore({ role: "Admin" }), true);
    assert.equal(canRmStockIn({ role: "Admin" }), true);
    assert.equal(canRmStockOut({ role: "LabelChecker" }), false);
    assert.equal(canViewRmStore({ role: "Admin", customAccess: access }), true);
    assert.equal(canRmStockOut({ role: "Admin", customAccess: access }), false);
    const cookie = sessionCustomAccess(access);
    assert.equal(cookie.permissions?.shmp.rm?.stockIn, true);
    assert.equal(cookie.permissions?.shmp.rm?.stockOut, false);

    const older = {
      companies: ["shmp"],
      modules: { shmp: ["rm"] },
      explicit: true,
      permissions: { version: 1 as const, shmp: {} },
    };
    assert.equal(shmpActionOn(older, "rm", "stockOut"), true);
    assert.equal(permissionsForEditor(older).shmp.rm?.stockIn, true);
    assert.equal(canViewRmStore({
      role: "Admin",
      customAccess: {
        ...access,
        permissions: {
          version: 1 as const,
          shmp: { rm: { view: false, stockIn: true, stockOut: true } },
        },
      },
    }), false);
  });

  it("keeps shift updates and biometric devices off until granted", () => {
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        hr: {
          actions: { create: false, read: true, update: true, delete: false },
          fields: { email: true },
          users: { mode: "all" },
          updateShift: true,
        },
        attendance: {
          users: { mode: "all" },
          attendance: { create: false, read: true, update: false, delete: false },
          fines: { create: false, read: false, update: false, delete: false },
          editExisting: false,
          devices: false,
        },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    const access = {
      companies: ["shmp"],
      modules: { shmp: ["hr", "attendance"] },
      explicit: true,
      permissions: saved.permissions,
    };
    assert.equal(shmpActionOn(access, "hr", "updateShift"), true);
    assert.equal(shmpActionOn(access, "hr", "update"), true);
    assert.equal(canUpdateHrShift({ role: "Admin", customAccess: access }), true);
    assert.equal(shmpActionOn(access, "attendance", "devices"), false);
    assert.equal(canSeeBiometricDevices({ role: "Admin", customAccess: access }), false);
    assert.equal(canUpdateHrShift({ role: "Supervisor" }), true);
    assert.equal(canSeeBiometricDevices({ role: "Supervisor" }), true);
    assert.equal(canSeeBiometricDevices({ role: "Admin" }), true);

    const withheld = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        hr: {
          actions: { read: true },
          fields: {},
          users: { mode: "all" },
        },
      },
    });
    assert.equal(withheld.ok, true);
    if (!withheld.ok) return;
    assert.equal(withheld.permissions.shmp.hr?.updateShift, false);
    const legacy = {
      companies: ["shmp"],
      modules: { shmp: ["hr", "attendance"] },
    };
    assert.equal(shmpActionOn(legacy, "hr", "updateShift"), true);
    assert.equal(shmpActionOn(legacy, "attendance", "devices"), true);

    const older = {
      companies: ["shmp"],
      modules: { shmp: ["hr", "attendance"] },
      explicit: true,
      permissions: {
        version: 1 as const,
        shmp: {
          hr: {
            actions: { create: false, read: true, update: true, delete: false },
            fields: {},
            users: { mode: "all" as const },
          },
          attendance: {
            users: { mode: "all" as const },
            fines: { create: false, read: false, update: false, delete: false },
            attendance: { create: false, read: true, update: false, delete: false },
            editExisting: false,
          },
        },
      },
    };
    assert.equal(shmpActionOn(older, "hr", "updateShift"), true);
    assert.equal(shmpActionOn(older, "attendance", "devices"), true);
    assert.equal(permissionsForEditor(older).shmp.hr?.updateShift, true);
    assert.equal(permissionsForEditor(older).shmp.attendance?.devices, true);
  });

  it("keeps My Products separate from inventory", () => {
    assert.equal(shmpModuleAllowed(legacy, "my-products"), true);
    assert.equal(shmpActionOn(legacy, "my-products", "delete"), true);
    const fresh = grantWhenEnabled("my-products");
    assert.equal("actions" in fresh && fresh.actions.read, true);
    assert.equal("actions" in fresh && fresh.actions.create, false);
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        "my-products": {
          actions: { read: true, update: true, create: false, delete: false },
          items: { mode: "selected", ids: ["mine-1", "mine-1"] },
        },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    const access = {
      companies: ["shmp"],
      modules: { shmp: ["inventory", "my-products"] },
      explicit: true,
      permissions: saved.permissions,
    };
    assert.equal(shmpActionOn(access, "my-products", "read"), true);
    assert.equal(shmpActionOn(access, "my-products", "update"), true);
    assert.equal(shmpActionOn(access, "my-products", "delete"), false);
    assert.equal(shmpRecordAllowed(access, "my-products", "items", "mine-1"), true);
    assert.equal(shmpRecordAllowed(access, "my-products", "items", "other"), false);
    const inventoryOnly = {
      companies: ["shmp"],
      modules: { shmp: ["inventory"] },
      explicit: true,
      permissions: {
        version: 1 as const,
        shmp: {
          inventory: {
            actions: { create: false, read: true, update: true, delete: false },
            fields: {},
            items: { mode: "all" as const },
          },
        },
      },
    };
    assert.equal(shmpModuleAllowed(inventoryOnly, "my-products"), false);
    const cookie = sessionCustomAccess(access);
    assert.deepEqual(cookie.permissions?.shmp["my-products"]?.items, {
      mode: "selected",
      ids: [],
    });
  });

  it("keeps the Sharjah dashboard card when an older vehicle grant is saved", () => {
    const saved = sanitizeShmpPermissions({
      version: 1,
      shmp: {
        dashboard: { fields: { "vehicle-sharjah": true, mulkiya: true } },
      },
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) return;
    assert.equal(saved.permissions.shmp.dashboard?.fields.sharjah, true);
    assert.equal(saved.permissions.shmp.dashboard?.fields.mulkiya, true);
    assert.equal(saved.permissions.shmp.dashboard?.fields["vehicle-sharjah"], undefined);
  });
});
