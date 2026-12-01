import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_PACKAGING_DRAFT,
  packagingSpecSummary,
  parsePackagingMaps,
  validatePackagingDraft,
} from "./packaging.ts";

describe("packaging drafts", () => {
  it("builds a carton with an opening purchase", () => {
    const result = validatePackagingDraft(
      "carton",
      {
        ...EMPTY_PACKAGING_DRAFT,
        name: "Mailer",
        lengthMm: "300",
        breadthMm: "400",
        heightMm: "200",
        ply: "3 Ply",
        sellingPrice: "12.5",
        supplierName: "Acme",
        purchasePrice: "9",
        quantityPurchased: "30",
      },
      "create",
    );
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.body.lengthMm, 300);
      assert.equal(result.body.quantityPurchased, 30);
    }
  });

  it("asks for the rest of a purchase when one purchase field is filled", () => {
    const result = validatePackagingDraft(
      "label",
      {
        ...EMPTY_PACKAGING_DRAFT,
        name: "Front",
        paperType: "Duplex",
        gsm: "300 GSM",
        lengthMm: "90",
        breadthMm: "40",
        supplierName: "Acme",
      },
      "create",
    );
    assert.deepEqual(result, { ok: false, error: "Purchase price is required" });
  });

  it("summarises each kind", () => {
    assert.equal(
      packagingSpecSummary({
        kind: "carton",
        lengthMm: 300,
        breadthMm: 400,
        heightMm: 200,
        ply: "3 Ply",
      }),
      "300 × 400 × 200 mm · 3 Ply",
    );
    assert.match(packagingSpecSummary({ kind: "box", boxType: "Window", bladeType: "With Blade" }), /Window/);
  });
});

describe("inventory packaging maps", () => {
  it("keeps one quantity per packaging item", () => {
    const id = "aaaaaaaaaaaaaaaaaaaaaaaa";
    assert.equal(
      parsePackagingMaps([
        { itemId: id, quantity: "2" },
        { itemId: id, quantity: "1" },
      ]).ok,
      false,
    );
    const parsed = parsePackagingMaps([{ itemId: id, quantity: "2" }]);
    assert.deepEqual(parsed, { ok: true, value: [{ itemId: id, quantity: 2 }] });
  });
});
