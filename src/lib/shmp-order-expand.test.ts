import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isOrderExpanded,
  nextExpandedOrderIds,
  orderDetailsToggleLabel,
} from "./shmp-order-expand.ts";

describe("orderDetailsToggleLabel", () => {
  it("asks to view details while the items are closed", () => {
    assert.equal(orderDetailsToggleLabel(false), "View details");
  });

  it("asks to hide details while the items are open", () => {
    assert.equal(orderDetailsToggleLabel(true), "Hide details");
  });
});

describe("nextExpandedOrderIds", () => {
  it("opens one order without closing another", () => {
    assert.deepEqual(nextExpandedOrderIds(["a"], "b"), ["a", "b"]);
  });

  it("closes only the order that was toggled", () => {
    assert.deepEqual(nextExpandedOrderIds(["a", "b"], "a"), ["b"]);
  });

  it("ignores a blank order id", () => {
    assert.deepEqual(nextExpandedOrderIds(["a"], "  "), ["a"]);
  });
});

describe("isOrderExpanded", () => {
  it("is true only for an open order id", () => {
    assert.equal(isOrderExpanded(["a", "b"], "b"), true);
    assert.equal(isOrderExpanded(["a"], "b"), false);
    assert.equal(isOrderExpanded(["a"], ""), false);
  });
});
