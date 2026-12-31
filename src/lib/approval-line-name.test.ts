import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lineProductName } from "./approval.ts";

describe("approval line names after a product is removed", () => {
  it("reads the saved line snapshot when the product record is gone", () => {
    assert.equal(
      lineProductName({
        product: "missing-product",
        itemName: "Steel mug",
        itemRef: "SH001",
      }),
      "Steel mug",
    );
  });
});
