import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  orderCardCartonRatioLabel,
  orderCardProductTitle,
  orderCardProductsFromOrder,
} from "./shmp-order-card.ts";

describe("orderCardCartonRatioLabel", () => {
  it("prefers carton ratio kind and value", () => {
    assert.equal(
      orderCardCartonRatioLabel({
        cartonRatioKind: "Pcs/Ctn",
        cartonRatioValue: 24,
        ratio: 48,
      }),
      "24 Pcs/Ctn",
    );
  });

  it("falls back to pieces per carton", () => {
    assert.equal(orderCardCartonRatioLabel({ ratio: 12 }), "12 / CTN");
    assert.equal(orderCardCartonRatioLabel({}), "");
  });
});

describe("orderCardProductsFromOrder", () => {
  it("reads attached card products", () => {
    const rows = orderCardProductsFromOrder({
      cardProducts: [
        {
          itemRef: "SH-ATC-3",
          cartonRatioKind: "Pcs/Ctn",
          cartonRatioValue: 24,
          notes: "Keep dry",
        },
      ],
    });
    assert.equal(orderCardProductTitle(rows[0]!), "SH-ATC-3");
    assert.equal(rows[0]?.notes, "Keep dry");
  });

  it("reads populated product lines when cardProducts is missing", () => {
    const rows = orderCardProductsFromOrder({
      productDetails: [
        {
          itemRef: "SNAP",
          product: {
            itemRef: "SH-GB-1",
            notes: "Fragile",
            cartonRatioValue: 6,
            cartonRatioKind: "Sets/Ctn",
          },
        },
      ],
    });
    assert.equal(rows[0]?.itemRef, "SH-GB-1");
    assert.equal(orderCardCartonRatioLabel(rows[0]!), "6 Sets/Ctn");
    assert.equal(rows[0]?.notes, "Fragile");
  });
});
