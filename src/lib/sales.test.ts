import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compactMoney,
  lineAggregate,
  readSalesCatalogPage,
  salesMoney,
  withPackingCartonRatio,
  withProductCartonRatio,
} from "./sales.ts";

describe("readSalesCatalogPage", () => {
  it("treats a bare array as the whole catalogue", () => {
    const page = readSalesCatalogPage([{ _id: "a" }, { _id: "b" }]);
    assert.equal(page.done, true);
    assert.equal(page.products.length, 2);
  });

  it("continues while the server says another page exists", () => {
    const page = readSalesCatalogPage({
      products: [{ _id: "a" }],
      hasMore: true,
    });
    assert.equal(page.done, false);
    assert.equal(page.products[0]._id, "a");
  });

  it("stops on a short page and on an empty page", () => {
    assert.equal(
      readSalesCatalogPage({ products: [{ _id: "a" }], hasMore: false }).done,
      true,
    );
    assert.equal(
      readSalesCatalogPage({ products: [], hasMore: true }).done,
      true,
    );
  });
});

describe("withPackingCartonRatio", () => {
  it("prices a saved carton line by sets per carton", () => {
    const [line] = withPackingCartonRatio(
      [{ itemRef: "RJ93733", cartonRatioValue: undefined, ratio: 160 }],
      [{ itemRef: "RJ93733", cartonRatioValue: 16 }],
    );
    assert.equal(line.cartonRatioValue, 16);
  });
});

describe("withProductCartonRatio", () => {
  it("prices a set product by sets per carton, not pieces per carton", () => {
    const [line] = withProductCartonRatio(
      [
        {
          productId: "fl-152",
          storeCost: 3.73,
          quantityReq: 100,
          unitReq: "CARTONS",
          ratio: 96,
          cartonRatioValue: undefined,
        },
      ],
      [{ _id: "fl-152", cartonRatioValue: 48, ratio: 96 }],
    );
    assert.equal(line.cartonRatioValue, 48);
    assert.equal(line.ratio, 96);
    assert.equal(lineAggregate(line), 17904);
  });
});

describe("compactMoney", () => {
  it("keeps small amounts at full precision", () => {
    assert.equal(compactMoney(0), "AED 0.00");
    assert.equal(compactMoney(2563.82), salesMoney(2563.82));
    assert.equal(compactMoney(9999.99), salesMoney(9999.99));
  });

  it("abbreviates thousands, millions, and billions", () => {
    assert.equal(compactMoney(10_000), "AED 10.0K");
    assert.equal(compactMoney(275_328.37), "AED 275.3K");
    assert.equal(compactMoney(64_983_416.19), "AED 65.0M");
    assert.equal(compactMoney(1_000_000), "AED 1.0M");
    assert.equal(compactMoney(2_500_000_000), "AED 2.5B");
  });

  it("preserves the minus sign on compact figures", () => {
    assert.equal(compactMoney(-64_983_416.19), "AED -65.0M");
    assert.equal(compactMoney(-12_500), "AED -12.5K");
  });

  it("treats non-finite values as zero", () => {
    assert.equal(compactMoney(Number.NaN), "AED 0.00");
    assert.equal(compactMoney(Number.POSITIVE_INFINITY), "AED 0.00");
  });
});
