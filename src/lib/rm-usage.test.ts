import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  draftCartonTotal,
  formatRmDateTime,
  formatRmQty,
  packagingSummary,
  approvalProductLabel,
  usageLogMatches,
  usageLogOrder,
  usageOrderLabel,
  usageProductLabel,
  usageQuantityLabel,
  usageShortage,
} from "./rm-usage.ts";

describe("packaging usage", () => {
  it("totals cartons and labels separately", () => {
    assert.deepEqual(
      packagingSummary([
        { kind: "Carton", quantity: 10 },
        { kind: "Label", quantity: 480 },
        { kind: "Other", quantity: 5 },
      ]),
      { cartons: 10, labels: 480 },
    );
  });

  it("reports how much a line is short", () => {
    assert.equal(usageShortage({ quantity: 96, balance: 50 }), 46);
    assert.equal(usageShortage({ quantity: 10, balance: 40 }), 0);
    assert.equal(usageShortage({ quantity: 10, balance: null }), 0);
  });

  it("sums only the carton quantities entered so far", () => {
    assert.equal(
      draftCartonTotal([
        { cartonQty: "6" },
        { cartonQty: "" },
        { cartonQty: "4" },
        { cartonQty: "0" },
      ]),
      10,
    );
  });

  it("formats quantities without trailing zeros", () => {
    assert.equal(formatRmQty(480), "480");
    assert.equal(formatRmQty(1.5), "1.5");
  });
});

describe("inventory usage log", () => {
  it("names the inventory and the order that used it", () => {
    assert.equal(usageProductLabel({ itemName: "Rose water", itemRef: "RW-1" }), "Rose water");
    assert.equal(usageProductLabel({ itemRef: "RW-1" }), "RW-1");
    assert.equal(usageProductLabel(null), "Inventory");
    assert.equal(
      approvalProductLabel({ itemName: "Rose water", itemRef: "RW-1" }),
      "Rose water",
    );
    assert.equal(approvalProductLabel(null), "Product no longer in catalogue");
    assert.equal(usageOrderLabel({ tempOrderInvoiceNo: "SH-104" }), "SH-104");
    assert.equal(usageOrderLabel(null), "");
  });

  it("describes the quantities that left stock", () => {
    assert.equal(
      usageQuantityLabel({ labels: 48, cartons: 2, boxes: 0 }),
      "48 labels · 2 cartons",
    );
    assert.equal(usageQuantityLabel({ labels: 0, cartons: 0, boxes: 0 }), "");
    assert.equal(
      usageQuantityLabel({
        packaging: { name: "Mailer", itemNumber: "CTN-00001", quantity: 10 },
      }),
      "10 × Mailer (CTN-00001)",
    );
  });

  it("puts the latest use first", () => {
    const ordered = usageLogOrder([
      { id: "old", receiptDate: "2026-11-01T10:00:00.000Z" },
      { id: "new", createdAt: "2026-11-20T10:00:00.000Z" },
      { id: "mid", receiptDate: "2026-11-10T10:00:00.000Z" },
    ]);
    assert.deepEqual(
      ordered.map((row) => row.id),
      ["new", "mid", "old"],
    );
  });

  it("matches a search against the product or the order", () => {
    const row = {
      product: { itemName: "Rose water", itemRef: "RW-1" },
      order: { tempOrderInvoiceNo: "SH-104" },
      remarks: "Label check",
    };
    assert.equal(usageLogMatches(row, "sh-104"), true);
    assert.equal(usageLogMatches(row, "rose"), true);
    assert.equal(usageLogMatches(row, "missing"), false);
    assert.equal(usageLogMatches(row, "  "), true);
  });

  it("leaves a blank when the timestamp cannot be read", () => {
    assert.equal(formatRmDateTime(""), "");
    assert.equal(formatRmDateTime("not-a-date"), "");
  });
});
