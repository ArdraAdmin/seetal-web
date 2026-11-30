import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  peekDeliveryListMemory,
  readDeliveryListSession,
  resetDeliveryListCache,
  saveDeliveryList,
} from "./shmp-delivery-cache.ts";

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
  };
}

const storage = memoryStorage();

beforeEach(() => {
  resetDeliveryListCache(storage);
});

const trip = {
  _id: "trip-1",
  deliveryDate: "2026-11-30T10:00:00.000Z",
  vehicleNumber: 4,
  remarks: "Vehicle 12",
  vehicle: { value: 12, scope: "shmp" },
  tempOrder: {
    _id: "order-1",
    tempOrderInvoiceNo: "SH-100",
    status: "Delivered",
    sales: { name: "Hidden" },
  },
  store: { storeName: "Al Ain Market", uid: "AA-01", city: "Al Ain" },
  lines: [
    {
      qty: 3,
      lineValue: 90,
      product: { itemName: "Storage box", itemRef: "SB-20", description: "large" },
    },
  ],
  totalValue: 90,
};

describe("delivery list cache", () => {
  it("keeps the last list in memory and session storage", () => {
    const saved = saveDeliveryList([trip], storage);
    assert.equal(saved[0]?.tempOrder?.tempOrderInvoiceNo, "SH-100");
    assert.equal(saved[0]?.store?.storeName, "Al Ain Market");
    assert.equal(saved[0]?.vehicle?.value, 12);
    assert.equal(saved[0]?.lines?.[0]?.product?.itemName, "Storage box");
    assert.equal("totalValue" in saved[0]!, false);
    assert.equal(saved[0]?.lines?.[0] && "lineValue" in saved[0].lines[0], false);
    assert.deepEqual(peekDeliveryListMemory(), saved);

    resetDeliveryListCache();
    assert.equal(peekDeliveryListMemory(), null);
    assert.deepEqual(readDeliveryListSession(storage), saved);
  });

  it("remembers an empty list so the next open is not a cold load", () => {
    saveDeliveryList([], storage);
    assert.deepEqual(peekDeliveryListMemory(), []);
    resetDeliveryListCache();
    assert.deepEqual(readDeliveryListSession(storage), []);
  });

  it("ignores a corrupt session snapshot", () => {
    storage.setItem("shmp.deliveries.list.v1", "{");
    assert.equal(readDeliveryListSession(storage), null);
  });
});
