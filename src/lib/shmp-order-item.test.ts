import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canMarkOrderItemComplete,
  formatOrderItemQtyLine,
  isOrderItemDone,
  orderLineUnitLabel,
  parseSplitAssignments,
  productionStatusClass,
  sortOrderLinesPendingFirst,
  qtyInCartons,
  wholeCartons,
  remainingCartons,
  resolveOrderLineUnit,
  shmpOrderItemViews,
  unitReqByProductId,
} from "./shmp-order-item.ts";

describe("parseSplitAssignments", () => {
  it("accepts a split that fits the unpacked cartons", () => {
    assert.deepEqual(
      parseSplitAssignments(
        [
          { employeeId: "a", cartonQty: "20" },
          { employeeId: "b", cartonQty: "30" },
        ],
        100,
      ),
      {
        ok: true,
        workers: [
          { employeeId: "a", cartonQty: 20 },
          { employeeId: "b", cartonQty: 30 },
        ],
      },
    );
  });

  it("rejects a split that packs more than is left", () => {
    const result = parseSplitAssignments(
      [
        { employeeId: "a", cartonQty: "20" },
        { employeeId: "b", cartonQty: "30" },
      ],
      40,
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /40 cartons/);
    }
  });

  it("rejects a missing worker or a repeated worker", () => {
    assert.equal(
      parseSplitAssignments([{ employeeId: "", cartonQty: "10" }], 10).ok,
      false,
    );
    assert.equal(
      parseSplitAssignments(
        [
          { employeeId: "a", cartonQty: "10" },
          { employeeId: "a", cartonQty: "5" },
        ],
        100,
      ).ok,
      false,
    );
  });
});

describe("remainingCartons", () => {
  it("uses the unpacked quantity from the order line", () => {
    assert.equal(remainingCartons({ remainingProduction: 40, ordered: 100 }), 40);
    assert.equal(remainingCartons({ ordered: 100, produced: 25 }), 75);
    assert.equal(remainingCartons({ remainingProduction: 0, ordered: 10 }), 0);
  });
});

describe("sortOrderLinesPendingFirst", () => {
  it("lifts pending lines and keeps the original order inside each group", () => {
    const sorted = sortOrderLinesPendingFirst([
      { id: "done-a", productionStatus: "Done" },
      { id: "pending-b", productionStatus: "Pending" },
      { id: "assigned-c", productionStatus: "Assigned" },
      { id: "pending-d", productionStatus: "" },
      { id: "done-e", productionStatus: "Done" },
    ]);
    assert.deepEqual(
      sorted.map((line) => line.id),
      ["pending-b", "pending-d", "done-a", "assigned-c", "done-e"],
    );
  });
});

describe("productionStatusClass", () => {
  it("uses a different color for pending and assigned", () => {
    assert.notEqual(
      productionStatusClass("Pending"),
      productionStatusClass("Assigned"),
    );
    assert.match(productionStatusClass("Pending"), /amber/);
    assert.match(productionStatusClass("Assigned"), /sky/);
    assert.match(productionStatusClass("Done"), /emerald/);
    assert.match(productionStatusClass(""), /amber/);
  });
});

describe("isOrderItemDone", () => {
  it("is true only for Done", () => {
    assert.equal(isOrderItemDone("Done"), true);
    assert.equal(isOrderItemDone("Assigned"), false);
    assert.equal(isOrderItemDone("Pending"), false);
    assert.equal(isOrderItemDone(""), false);
  });
});

describe("canMarkOrderItemComplete", () => {
  it("shows the action after a worker is assigned", () => {
    assert.equal(
      canMarkOrderItemComplete({ productionStatus: "Assigned" }),
      true,
    );
    assert.equal(
      canMarkOrderItemComplete({
        productionStatus: "Pending",
        assignedWorkers: [{ employeeId: "w1" }],
      }),
      true,
    );
  });

  it("hides the action when the item is already done or unassigned", () => {
    assert.equal(
      canMarkOrderItemComplete({ productionStatus: "Done" }),
      false,
    );
    assert.equal(
      canMarkOrderItemComplete({
        productionStatus: "Done",
        assignedWorkers: [{ employeeId: "w1" }],
      }),
      false,
    );
    assert.equal(
      canMarkOrderItemComplete({ productionStatus: "Pending" }),
      false,
    );
    assert.equal(canMarkOrderItemComplete({}), false);
  });
});

describe("orderLineUnitLabel", () => {
  it("maps PCS and CARTONS to display labels", () => {
    assert.equal(orderLineUnitLabel("PCS"), "pcs");
    assert.equal(orderLineUnitLabel("pcs"), "pcs");
    assert.equal(orderLineUnitLabel("CARTONS"), "cartons");
    assert.equal(orderLineUnitLabel("CTN"), "cartons");
    assert.equal(orderLineUnitLabel(""), "cartons");
  });
});

describe("unitReqByProductId", () => {
  it("indexes unitReq by product id", () => {
    const map = unitReqByProductId([
      { product: { _id: "p1" }, unitReq: "PCS" },
      { product: "p2", unitReq: "CARTONS" },
      { product: { _id: "p3" }, unitReq: "  " },
    ]);
    assert.equal(map.get("p1"), "PCS");
    assert.equal(map.get("p2"), "CARTONS");
    assert.equal(map.has("p3"), false);
  });
});

describe("qtyInCartons", () => {
  it("converts PCS using pieces per carton", () => {
    assert.equal(qtyInCartons(2400, "PCS", 24), 100);
    assert.equal(qtyInCartons(50, "CARTONS", 24), 50);
  });

  it("drops the fraction so a carton count is never a decimal", () => {
    assert.equal(wholeCartons(110.91), 110);
    assert.equal(wholeCartons(110.916666666666), 110);
    assert.equal(qtyInCartons(50.92, "CARTONS", 24), 50);
    assert.equal(qtyInCartons(30, "PCS", 24), 1);
    assert.equal(wholeCartons(0), 0);
  });
});

describe("formatOrderItemQtyLine", () => {
  it("shows quantities in the line unit", () => {
    assert.equal(
      formatOrderItemQtyLine({
        ordered: 50,
        produced: 0,
        ready: 0,
        delivered: 0,
        unit: "CARTONS",
      }),
      "50 cartons ordered · 0 cartons packed · 0 cartons ready · 0 cartons delivered",
    );
    assert.equal(
      formatOrderItemQtyLine({
        ordered: 2400,
        produced: 30,
        ready: 30,
        delivered: 0,
        unit: "PCS",
      }),
      "2400 pcs ordered · 30 pcs packed · 30 pcs ready · 0 pcs delivered",
    );
  });
});

describe("resolveOrderLineUnit", () => {
  it("prefers the saved unit, then the order map, then the product", () => {
    const units = new Map([["p1", "PCS"]]);
    assert.equal(
      resolveOrderLineUnit({ unitReq: "CARTONS", product: { _id: "p1" } }, units),
      "CARTONS",
    );
    assert.equal(resolveOrderLineUnit({ product: { _id: "p1" } }, units), "PCS");
    assert.equal(
      resolveOrderLineUnit({ product: { _id: "p2", unit: "PCS" } }, units),
      "PCS",
    );
    assert.equal(resolveOrderLineUnit({ product: { _id: "p3" } }, units), "CARTONS");
  });
});

describe("shmpOrderItemViews", () => {
  it("shows pending items first with quantities and packing workers", () => {
    const views = shmpOrderItemViews(
      [
        {
          product: {
            _id: "done",
            itemName: "Packed soap",
            itemRef: "SOAP-1",
            imagePath: "https://cdn.example/soap-1.jpg",
          },
          ordered: 10,
          produced: 10,
          ready: 10,
          delivered: 0,
          productionStatus: "Done",
          assignedWorkers: [{ employee: { name: "Asha" }, cartonQty: 10 }],
        },
        {
          product: { _id: "open", itemName: "Open soap", itemRef: "SOAP-2" },
          ordered: 2400,
          produced: 0,
          ready: 0,
          delivered: 0,
          productionStatus: "Pending",
          unitReq: "PCS",
        },
      ],
      [{ product: { _id: "open" }, unitReq: "PCS" }],
    );

    assert.equal(views[0]?.name, "Open soap");
    assert.equal(views[0]?.ref, "SOAP-2");
    assert.equal(views[0]?.status, "Pending");
    assert.equal(
      views[0]?.qtyLine,
      "2400 pcs ordered · 0 pcs packed · 0 pcs ready · 0 pcs delivered",
    );
    assert.deepEqual(views[0]?.workers, []);
    assert.equal(views[1]?.name, "Packed soap");
    assert.equal(views[1]?.imagePath, "https://cdn.example/soap-1.jpg");
    assert.equal(views[0]?.imagePath, undefined);
    assert.deepEqual(views[1]?.workers, [
      { name: "Asha", qtyLabel: "10 cartons" },
    ]);
  });

  it("falls back when an item has no name, ref, or status", () => {
    const views = shmpOrderItemViews([
      { product: { _id: "p9" }, ordered: 2 },
    ]);
    assert.equal(views[0]?.name, "Item");
    assert.equal(views[0]?.ref, "p9");
    assert.equal(views[0]?.status, "Pending");
    assert.equal(views[0]?.imagePath, undefined);
    assert.equal(
      views[0]?.qtyLine,
      "2 cartons ordered · 0 cartons packed · 0 cartons ready · 0 cartons delivered",
    );
  });

  it("returns no rows when the order has no lines", () => {
    assert.deepEqual(shmpOrderItemViews(undefined), []);
    assert.deepEqual(shmpOrderItemViews([]), []);
  });

  it("keeps carton ratio fields and notes on the item view", () => {
    const views = shmpOrderItemViews([
      {
        product: {
          _id: "p5",
          itemName: "Glass bowl",
          itemRef: "SH-GB-46525",
          cartonRatioKind: "Pcs/Ctn",
          cartonRatioValue: 20,
          ratio: 20,
          notes: "  Keep dry  ",
        },
        ordered: 4,
        ratio: 20,
      },
    ]);
    assert.equal(views[0]?.productId, "p5");
    assert.equal(views[0]?.cartonRatioKind, "Pcs/Ctn");
    assert.equal(views[0]?.cartonRatioValue, 20);
    assert.equal(views[0]?.ratio, 20);
    assert.equal(views[0]?.notes, "Keep dry");
  });

  it("keeps a gallery image path on the item view", () => {
    const views = shmpOrderItemViews([
      {
        product: {
          _id: "p4",
          itemName: "Gallery box",
          imagePath: [
            "https://cdn.example/a.jpg",
            "https://cdn.example/b.jpg",
          ],
        },
        ordered: 1,
      },
    ]);
    assert.deepEqual(views[0]?.imagePath, [
      "https://cdn.example/a.jpg",
      "https://cdn.example/b.jpg",
    ]);
  });
});
