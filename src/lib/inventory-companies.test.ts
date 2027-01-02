import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activeInventoryCompany,
  combinedInventoryCompanyIds,
  inventoryCompanyHref,
  inventoryCompanyLabel,
  inventoryFieldsFromRecord,
  parseInventoryCompanyKey,
} from "./inventory-companies.ts";

describe("inventory company tabs", () => {
  it("names the three Seetal catalogues", () => {
    assert.equal(inventoryCompanyLabel("stl"), "STL");
    assert.equal(inventoryCompanyLabel("shlaxmi"), "SH Lakshmi");
    assert.equal(inventoryCompanyLabel("sarvah"), "Sarvah");
    assert.equal(inventoryCompanyHref("sarvah"), "/admin/inventory/company/sarvah");
    assert.equal(inventoryCompanyHref("shlaxmi"), "/admin/inventory/company/shlaxmi");
  });

  it("opens the requested company when that catalogue is allowed", () => {
    const allowed = ["stl", "shlaxmi", "sarvah"] as const;
    assert.equal(activeInventoryCompany("sarvah", allowed), "sarvah");
    assert.equal(activeInventoryCompany("shlaxmi", allowed), "shlaxmi");
    assert.equal(activeInventoryCompany("stl", allowed), "stl");
  });

  it("falls back to STL for a missing or unknown choice", () => {
    const allowed = ["stl", "shlaxmi", "sarvah"] as const;
    assert.equal(activeInventoryCompany(null, allowed), "stl");
    assert.equal(activeInventoryCompany("shmp", allowed), "stl");
    assert.equal(parseInventoryCompanyKey("Sarvah"), "sarvah");
    assert.equal(parseInventoryCompanyKey("seetal"), null);
  });

  it("does not open a company the account cannot use", () => {
    assert.equal(activeInventoryCompany("sarvah", ["stl", "shlaxmi"]), "stl");
    assert.equal(activeInventoryCompany("stl", ["sarvah"]), "sarvah");
    assert.equal(activeInventoryCompany("stl", []), null);
  });

  it("collects STL, SH Lakshmi, and Sarvah ids for the combined list", () => {
    const companies = [
      { _id: "stl-1", name: "STL" },
      { _id: "lakshmi-1", name: "SH Lakshmi" },
      { _id: "sarvah-1", name: "Sarvah" },
      { _id: "shmp-1", name: "SHMP" },
    ];
    const resolve = (key: "stl" | "shlaxmi" | "sarvah") => {
      const match = companies.find((company) => {
        if (key === "stl") return company.name === "STL";
        if (key === "shlaxmi") return company.name === "SH Lakshmi";
        return company.name === "Sarvah";
      });
      return match ? { id: match._id } : null;
    };
    assert.deepEqual(
      combinedInventoryCompanyIds(["stl", "shlaxmi", "sarvah"], companies, resolve),
      ["stl-1", "lakshmi-1", "sarvah-1"],
    );
    assert.deepEqual(
      combinedInventoryCompanyIds(["sarvah"], companies, resolve),
      ["sarvah-1"],
    );
    assert.deepEqual(combinedInventoryCompanyIds([], companies, resolve), []);
  });
});

describe("inventoryFieldsFromRecord", () => {
  it("keeps price, unit, stock, and carton ratio for the inventory row", () => {
    assert.deepEqual(
      inventoryFieldsFromRecord({
        unit: "Sets",
        ratio: 160,
        cartonRatioValue: 16,
        sellingPrice: 6.95,
        isDisplay: false,
        inQty: { amountInCartons: 1, amountInUnits: 4 },
      }),
      {
        unit: "Sets",
        ratio: 160,
        cartonRatioValue: 16,
        sellingPrice: 6.95,
        isDisplay: false,
        inQty: { amountInCartons: 1, amountInUnits: 4 },
      },
    );
  });

  it("ignores blank catalogue fields", () => {
    assert.deepEqual(inventoryFieldsFromRecord({ unit: "  ", ratio: "nope" }), {});
  });
});
