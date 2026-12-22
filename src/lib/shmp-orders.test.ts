import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cartonProgressLabel,
  dispatchFromLines,
  isShmpBoardInvoice,
  isShmpOrderPath,
  orderMatchesQuery,
  orderPayableAmount,
  isOrderCancelled,
  orderSection,
  orderStatusClass,
  orderStoreName,
  orderStoreUid,
  sortOrdersPendingFirst,
  readyDeliveryLines,
} from "./shmp-orders.ts";

const order = {
  _id: "ord1",
  tempOrderInvoiceNo: "shmp/pratham/0006",
  status: "InProduction",
  store: { storeName: "Al Ain Market", uid: "AA-01" },
};

describe("isShmpOrderPath", () => {
  it("keeps SHMP paths and drops other companies", () => {
    assert.equal(isShmpOrderPath("SHMP/Lav Sales/0008"), true);
    assert.equal(isShmpOrderPath("shmp/pratham/0006"), true);
    assert.equal(isShmpOrderPath("Sarvah/Nikesh/0111"), false);
    assert.equal(isShmpOrderPath("STL/Nikesh/0001"), false);
    assert.equal(isShmpOrderPath("SH Lakshmi/Akshay/0004"), false);
    assert.equal(isShmpOrderPath(""), false);
  });
});

describe("isShmpBoardInvoice", () => {
  it("lists SHMP paths and the two restored Lav Sales invoices", () => {
    assert.equal(isShmpBoardInvoice("SHMP/Lav Sales/0008"), true);
    assert.equal(isShmpBoardInvoice("Sarvah/Lav Sales/0002"), true);
    assert.equal(isShmpBoardInvoice("Sarvah/Lav Sales/0003"), true);
    assert.equal(isShmpBoardInvoice("  Sarvah/Lav Sales/0002  "), true);
    assert.equal(isShmpBoardInvoice("Sarvah/Nikesh/0111"), false);
    assert.equal(isShmpBoardInvoice("Sarvah/Lav Sales/0001"), false);
    assert.equal(isShmpBoardInvoice("STL/Nikesh/0001"), false);
    assert.equal(isShmpBoardInvoice(""), false);
  });
});

describe("orderStoreName", () => {
  it("reads the populated store name", () => {
    assert.equal(orderStoreName(order.store), "Al Ain Market");
    assert.equal(orderStoreName("6ae0b711b995698f546c2e93"), "");
    assert.equal(orderStoreName(null), "");
  });
});

describe("orderStoreUid", () => {
  it("reads the store uid when populated", () => {
    assert.equal(orderStoreUid(order.store), "AA-01");
    assert.equal(orderStoreUid(null), "");
  });
});

describe("orderSection", () => {
  it("keeps a new order pending until cartons are packed", () => {
    assert.equal(
      orderSection({
        dispatch: { ordered: 100, produced: 0, delivered: 0, ready: 0 },
      }),
      "pending",
    );
  });

  it("is ready while packed cartons have not been delivered", () => {
    assert.equal(
      orderSection({
        status: "InProduction",
        dispatch: { ordered: 100, produced: 40, delivered: 0, ready: 40 },
      }),
      "ready",
    );
  });

  it("returns to pending after those packed cartons are delivered", () => {
    assert.equal(
      orderSection({
        dispatch: { ordered: 100, produced: 40, delivered: 40, ready: 0 },
      }),
      "pending",
    );
  });

  it("is delivered when every ordered carton has gone out", () => {
    assert.equal(
      orderSection({
        dispatch: { section: "delivered", ordered: 100, delivered: 100, ready: 0 },
      }),
      "delivered",
    );
  });

  it("keeps a cancelled order out of pending even when nothing was packed", () => {
    assert.equal(isOrderCancelled("Cancelled"), true);
    assert.equal(isOrderCancelled("InProduction"), false);
    assert.equal(
      orderSection({
        status: "Cancelled",
        dispatch: { section: "pending", ordered: 100, delivered: 0, ready: 0 },
      }),
      "cancelled",
    );
  });
});

describe("readyDeliveryLines", () => {
  it("sends every packed carton that is still waiting", () => {
    assert.deepEqual(
      readyDeliveryLines([
        { product: { _id: "p1", itemName: "Mug" }, ready: 20 },
        { product: { _id: "p2", itemName: "Jar" }, ready: 0 },
      ]),
      [{ productId: "p1", qty: 20, name: "Mug" }],
    );
  });
});

describe("dispatchFromLines", () => {
  it("builds the order totals from item quantities", () => {
    assert.deepEqual(
      dispatchFromLines([{ ordered: 100, produced: 50, delivered: 20 }]),
      {
        ordered: 100,
        produced: 50,
        delivered: 20,
        ready: 30,
        section: "ready",
      },
    );
    assert.equal(
      cartonProgressLabel({
        ordered: 100,
        produced: 50,
        ready: 30,
        delivered: 20,
      }),
      "50 cartons packed · 30 cartons ready · 20 cartons delivered of 100",
    );
  });

  it("converts PCS line qtys into cartons for order totals", () => {
    assert.deepEqual(
      dispatchFromLines([
        { ordered: 50, produced: 0, delivered: 0, unitReq: "CARTONS" },
        { ordered: 100, produced: 0, delivered: 0, unitReq: "CARTONS" },
        {
          ordered: 2400,
          produced: 30,
          delivered: 0,
          unitReq: "PCS",
          ratio: 24,
        },
      ]),
      {
        ordered: 250,
        produced: 1,
        delivered: 0,
        ready: 1,
        section: "ready",
      },
    );
  });

  it("counts a fractional carton as the whole carton below it", () => {
    assert.deepEqual(
      dispatchFromLines([
        { ordered: 110.91, produced: 50.92, delivered: 0, unitReq: "CARTONS" },
      ]),
      {
        ordered: 110,
        produced: 50,
        delivered: 0,
        ready: 50,
        section: "ready",
      },
    );
    assert.equal(
      cartonProgressLabel({
        ordered: 110.916666666666,
        produced: 50.92,
        ready: 50.92,
        delivered: 0,
      }),
      "50 cartons packed · 50 cartons ready · 0 cartons delivered of 110",
    );
  });
});

describe("orderPayableAmount", () => {
  it("prefers payable, then totalCost, else zero", () => {
    assert.equal(orderPayableAmount({ payableAmount: 1200, totalCost: 1000 }), 1200);
    assert.equal(orderPayableAmount({ payableAmount: null, totalCost: 1000 }), 1000);
    assert.equal(orderPayableAmount({}), 0);
    assert.equal(orderPayableAmount({ payableAmount: Number.NaN }), 0);
  });
});

describe("orderMatchesQuery", () => {
  it("matches invoice path or store name", () => {
    assert.equal(orderMatchesQuery(order, ""), true);
    assert.equal(orderMatchesQuery(order, "0006"), true);
    assert.equal(orderMatchesQuery(order, "al ain"), true);
    assert.equal(orderMatchesQuery(order, "aa-01"), true);
    assert.equal(orderMatchesQuery(order, "missing"), false);
  });
});

describe("sortOrdersPendingFirst", () => {
  it("puts pending orders first and keeps the rest in place", () => {
    const sorted = sortOrdersPendingFirst([
      { id: "prod-a", status: "InProduction" },
      { id: "pending-b", status: "Pending" },
      { id: "prod-c", status: "InProduction" },
      { id: "pending-d", status: "" },
      { id: "ready-e", status: "Ready to deliver" },
    ]);
    assert.deepEqual(
      sorted.map((order) => order.id),
      ["pending-b", "pending-d", "prod-a", "prod-c", "ready-e"],
    );
  });
});

describe("orderStatusClass", () => {
  it("maps lifecycle statuses to distinct badge colors", () => {
    assert.match(orderStatusClass("Pending"), /amber/);
    assert.match(orderStatusClass("Confirmed"), /sky/);
    assert.match(orderStatusClass("Delivered"), /emerald/);
    assert.match(orderStatusClass("Ready to deliver"), /violet/);
    assert.match(orderStatusClass("InProduction"), /indigo/);
    assert.match(orderStatusClass("Cancelled"), /rose/);
    assert.match(orderStatusClass("Something else"), /slate/);
  });
});
