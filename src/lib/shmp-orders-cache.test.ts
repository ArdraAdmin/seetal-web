import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { ordersIncludeBoardDispatch } from "./shmp-orders.ts";
import {
  peekOrdersBoardMemory,
  readOrdersBoardSession,
  resetOrdersBoardCache,
  saveOrdersBoard,
} from "./shmp-orders-cache.ts";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    raw: () => map.values().next().value as string | undefined,
  };
}

const storage = memoryStorage();

beforeEach(() => {
  resetOrdersBoardCache(storage);
});

const order = {
  _id: "ord1",
  tempOrderInvoiceNo: "shmp/pratham/0006",
  status: "InProduction",
  store: { storeName: "Al Ain Market", uid: "AA-01", city: "Al Ain" },
  payableAmount: 1200,
  totalCost: 900,
  productDetails: [{ quantityReq: 50 }],
  dispatch: {
    ordered: 100,
    produced: 40,
    delivered: 0,
    ready: 40,
    section: "ready" as const,
  },
};

describe("orders board cache", () => {
  it("keeps the last board in memory and session storage", () => {
    const saved = saveOrdersBoard([order], storage);
    assert.equal(saved[0]?.tempOrderInvoiceNo, "shmp/pratham/0006");
    assert.equal(saved[0]?.store && saved[0].store.storeName, "Al Ain Market");
    assert.equal(saved[0]?.dispatch?.section, "ready");
    assert.equal("productDetails" in saved[0]!, false);
    assert.deepEqual(saved[0]?.cardProducts, []);

    const withProducts = saveOrdersBoard(
      [
        {
          ...order,
          cardProducts: [
            {
              itemRef: "SH-ATC-3",
              cartonRatioKind: "Pcs/Ctn",
              cartonRatioValue: 24,
              notes: "Keep dry",
            },
          ],
        },
      ],
      storage,
    );
    assert.equal(withProducts[0]?.cardProducts?.[0]?.itemRef, "SH-ATC-3");
    assert.equal(withProducts[0]?.cardProducts?.[0]?.notes, "Keep dry");
    assert.equal("productDetails" in withProducts[0]!, false);
    assert.deepEqual(peekOrdersBoardMemory(), withProducts);

    resetOrdersBoardCache();
    assert.equal(peekOrdersBoardMemory(), null);
    assert.deepEqual(readOrdersBoardSession(storage), withProducts);
  });

  it("remembers an empty board so the next open is not a cold load", () => {
    saveOrdersBoard([], storage);
    assert.deepEqual(peekOrdersBoardMemory(), []);
    resetOrdersBoardCache();
    assert.deepEqual(readOrdersBoardSession(storage), []);
  });

  it("ignores a corrupt session snapshot", () => {
    storage.setItem("shmp.orders.board.v2", "{");
    assert.equal(readOrdersBoardSession(storage), null);
  });
});

describe("ordersIncludeBoardDispatch", () => {
  it("trusts the list when every order already has a board section", () => {
    assert.equal(
      ordersIncludeBoardDispatch([
        { dispatch: { section: "pending" } },
        { dispatch: { section: "ready" } },
        { dispatch: { section: "cancelled" } },
      ]),
      true,
    );
    assert.equal(ordersIncludeBoardDispatch([]), true);
  });

  it("asks for a detail rebuild when a section is missing", () => {
    assert.equal(
      ordersIncludeBoardDispatch([{ dispatch: { ordered: 10, ready: 2 } }]),
      false,
    );
    assert.equal(ordersIncludeBoardDispatch([{ dispatch: null }]), false);
  });
});
