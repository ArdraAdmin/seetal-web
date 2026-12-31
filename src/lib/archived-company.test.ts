import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isArchivedCompany,
  isHoldingCompany,
  isStlArchiveCompany,
} from "./archived-company.ts";
import { isProductAllowed, type SalesCompanyAccess } from "./sales-company.ts";
import type { Product } from "./types.ts";

const access: SalesCompanyAccess = {
  companyIds: ["arch"],
  companyNames: ["Archived"],
  includeUnassigned: true,
};

describe("isArchivedCompany", () => {
  it("recognises the Archived company and ignores selling companies", () => {
    assert.equal(isArchivedCompany({ name: "Archived" }), true);
    assert.equal(isArchivedCompany({ prefix: "ARCHIVED" }), true);
    assert.equal(isArchivedCompany({ name: "STL" }), false);
    assert.equal(isArchivedCompany({ name: "Seetal" }), false);
    assert.equal(isArchivedCompany({ name: "stl-archive" }), false);
  });
});

describe("isStlArchiveCompany", () => {
  it("recognises stl-archive and ignores STL", () => {
    assert.equal(isStlArchiveCompany({ name: "stl-archive" }), true);
    assert.equal(isStlArchiveCompany({ prefix: "STL-ARCHIVE" }), true);
    assert.equal(isStlArchiveCompany({ name: "STL" }), false);
    assert.equal(isHoldingCompany({ name: "stl-archive" }), true);
    assert.equal(isHoldingCompany({ name: "Archived" }), true);
    assert.equal(isHoldingCompany({ name: "STL" }), false);
  });
});

describe("archived products in the sales catalogue", () => {
  it("stays hidden even when the salesman is assigned that company", () => {
    const product = {
      _id: "p1",
      company: { _id: "arch", name: "Archived" },
    } as Product;
    assert.equal(isProductAllowed(product, access), false);
  });

  it("hides stl-archive products from sales orders", () => {
    const product = {
      _id: "p3",
      company: { _id: "stl-arch", name: "stl-archive" },
    } as Product;
    assert.equal(
      isProductAllowed(product, {
        companyIds: ["stl-arch"],
        companyNames: ["stl-archive"],
        includeUnassigned: true,
      }),
      false,
    );
  });

  it("still shows a normal company product", () => {
    const product = {
      _id: "p2",
      company: { _id: "stl", name: "STL" },
    } as Product;
    assert.equal(
      isProductAllowed(product, {
        companyIds: ["stl"],
        companyNames: ["STL"],
        includeUnassigned: false,
      }),
      true,
    );
  });
});
