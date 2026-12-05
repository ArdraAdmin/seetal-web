import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attendanceFilterHref,
  categorySliceTotal,
  hrFilterHref,
  inventoryCategoryLabel,
  parseHrDayFilter,
  shmpInventoryCategoryRows,
  shmpStockSnapshot,
} from "./shmp-dashboard.ts";

describe("parseHrDayFilter", () => {
  it("accepts known HR day filters", () => {
    assert.equal(parseHrDayFilter("present"), "present");
    assert.equal(parseHrDayFilter("absent"), "absent");
    assert.equal(parseHrDayFilter("leave"), "leave");
    assert.equal(parseHrDayFilter("total"), "total");
    assert.equal(parseHrDayFilter("late"), "late");
  });

  it("rejects unknown or empty values", () => {
    assert.equal(parseHrDayFilter("holiday"), null);
    assert.equal(parseHrDayFilter(""), null);
    assert.equal(parseHrDayFilter(null), null);
    assert.equal(parseHrDayFilter(undefined), null);
  });
});

describe("attendanceFilterHref", () => {
  it("builds the attendance roster deep link", () => {
    assert.equal(attendanceFilterHref("present"), "/shmp/attendance?filter=present");
    assert.equal(attendanceFilterHref("leave"), "/shmp/attendance?filter=leave");
    assert.equal(attendanceFilterHref("late"), "/shmp/attendance?filter=late");
    assert.equal(hrFilterHref("absent"), "/shmp/attendance?filter=absent");
  });
});

describe("shmpInventoryCategoryRows", () => {
  it("groups on-hand SHMP stock by master category and skips empty stock", () => {
    const rows = shmpInventoryCategoryRows([
      {
        sellingPrice: 10,
        ratio: 2,
        inQty: { amountInCartons: 3, amountInUnits: 0 },
        category: { masterCategoryName: "Tiles — Floor" },
      },
      {
        sellingPrice: 5,
        ratio: 1,
        inQty: { amountInCartons: 4, amountInUnits: 0 },
        category: { masterCategory: "Tiles" },
      },
      {
        sellingPrice: 8,
        ratio: 1,
        inQty: { amountInCartons: 2, amountInUnits: 0 },
        category: { subCategory: "Basins" },
      },
      {
        sellingPrice: 20,
        ratio: 1,
        inQty: { amountInCartons: 0, amountInUnits: 0 },
        categoryName: "Ignored",
      },
    ]);
    assert.deepEqual(rows, [
      {
        key: "Tiles",
        label: "Tiles",
        value: 80,
        products: [
          {
            id: "Item||0",
            name: "Item",
            itemCode: "",
            cartons: 3,
            units: 0,
            value: 60,
          },
          {
            id: "Item||1",
            name: "Item",
            itemCode: "",
            cartons: 4,
            units: 0,
            value: 20,
          },
        ],
      },
      {
        key: "Basins",
        label: "Basins",
        value: 16,
        products: [
          {
            id: "Item||2",
            name: "Item",
            itemCode: "",
            cartons: 2,
            units: 0,
            value: 16,
          },
        ],
      },
    ]);
    assert.equal(categorySliceTotal(rows), 96);
    assert.equal(inventoryCategoryLabel({}), "Uncategorised");
  });

  it("uses the SHMP category name and hides a raw category id", () => {
    const rows = shmpInventoryCategoryRows([
      {
        sellingPrice: 10,
        ratio: 1,
        inQty: { amountInCartons: 2, amountInUnits: 0 },
        shmpMasterCategory: "Candles",
        shmpSubCategory: "Tea lights",
        category: "6738131fcf834582ccc6f6ec",
      },
      {
        sellingPrice: 4,
        ratio: 1,
        inQty: { amountInCartons: 1, amountInUnits: 0 },
        shmpSubCategory: "Basins",
        category: "6738131fcf834582ccc6f6ec",
      },
      {
        sellingPrice: 3,
        ratio: 1,
        inQty: { amountInCartons: 1, amountInUnits: 0 },
        category: "6738131fcf834582ccc6f6ec",
      },
    ]);
    assert.deepEqual(rows, [
      {
        key: "Candles",
        label: "Candles",
        value: 20,
        products: [
          {
            id: "Item||0",
            name: "Item",
            itemCode: "",
            cartons: 2,
            units: 0,
            value: 20,
          },
        ],
      },
      {
        key: "Basins",
        label: "Basins",
        value: 4,
        products: [
          {
            id: "Item||1",
            name: "Item",
            itemCode: "",
            cartons: 1,
            units: 0,
            value: 4,
          },
        ],
      },
      {
        key: "Uncategorised",
        label: "Uncategorised",
        value: 3,
        products: [
          {
            id: "Item||2",
            name: "Item",
            itemCode: "",
            cartons: 1,
            units: 0,
            value: 3,
          },
        ],
      },
    ]);
    assert.equal(
      inventoryCategoryLabel({
        shmpMasterCategory: "Gifting — Party",
        category: "6738131fcf834582ccc6f6ec",
      }),
      "Gifting",
    );
  });

  it("resolves a category id and lists the stocked products", () => {
    const rows = shmpInventoryCategoryRows(
      [
        {
          _id: "jar",
          itemName: "PET jar 2000ml",
          itemRef: "2562418",
          sellingPrice: 10,
          ratio: 1,
          inQty: { amountInCartons: 4, amountInUnits: 2 },
          shmpCategoryId: "cat-jars",
          category: "6738131fcf834582ccc6f6ec",
        },
      ],
      { byId: { "cat-jars": "Jars" } },
    );
    assert.deepEqual(rows, [
      {
        key: "Jars",
        label: "Jars",
        value: 60,
        products: [
          {
            id: "jar",
            name: "PET jar 2000ml",
            itemCode: "2562418",
            cartons: 4,
            units: 2,
            value: 60,
          },
        ],
      },
    ]);
  });

  it("returns no rows when there is no stock", () => {
    assert.deepEqual(shmpInventoryCategoryRows([]), []);
    assert.equal(categorySliceTotal([]), 0);
  });
});

describe("shmpStockSnapshot", () => {
  it("returns an empty snapshot for no products", () => {
    assert.deepEqual(shmpStockSnapshot([]), { skus: 0, value: 0 });
  });

  it("values own stock as price times cartons and loose units", () => {
    assert.deepEqual(
      shmpStockSnapshot([
        {
          sellingPrice: 12.5,
          ratio: 4,
          inQty: { amountInCartons: 2, amountInUnits: 3 },
        },
        {
          sellingPrice: 8,
          ratio: 0,
          inQty: { amountInCartons: 1, amountInUnits: 0 },
        },
      ]),
      { skus: 2, value: 12.5 * (2 * 4 + 3) + 8 },
    );
  });

  it("prices a carton by the carton ratio, not the piece count", () => {
    assert.equal(
      shmpStockSnapshot([
        {
          sellingPrice: 10,
          sellingPriceUnit: "AED/Set",
          ratio: 160,
          cartonRatioValue: 16,
          inQty: { amountInCartons: 2, amountInUnits: 80 },
        },
      ]).value,
      10 * (2 * 16 + 80 / 10),
    );
  });

  it("prices piece and carton stock in that price unit", () => {
    assert.equal(
      shmpStockSnapshot([
        {
          sellingPrice: 2,
          sellingPriceUnit: "AED/Piece",
          ratio: 160,
          cartonRatioValue: 16,
          inQty: { amountInCartons: 1, amountInUnits: 5 },
        },
      ]).value,
      2 * (160 + 5),
    );
    assert.equal(
      shmpStockSnapshot([
        {
          sellingPrice: 50,
          sellingPriceUnit: "AED/Cartons",
          ratio: 16,
          inQty: { amountInCartons: 3, amountInUnits: 8 },
        },
      ]).value,
      50 * (3 + 8 / 16),
    );
  });

  it("leaves zero stock out of the value", () => {
    assert.equal(
      shmpStockSnapshot([
        {
          sellingPrice: 25,
          ratio: 12,
          inQty: { amountInCartons: 0, amountInUnits: 0 },
        },
      ]).value,
      0,
    );
  });
});
