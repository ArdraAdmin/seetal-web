import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { shouldSearchProductsOnKey } from "./product-picker-search.ts";

describe("product picker search key", () => {
  it("searches when Enter is pressed", () => {
    assert.equal(shouldSearchProductsOnKey("Enter"), true);
  });

  it("leaves other keys to the field", () => {
    assert.equal(shouldSearchProductsOnKey("a"), false);
    assert.equal(shouldSearchProductsOnKey("Escape"), false);
    assert.equal(shouldSearchProductsOnKey("Tab"), false);
  });
});

describe("order product picker search controls", () => {
  it("keeps search off a nested form so the order page does not submit", () => {
    const source = readFileSync(
      new URL("../components/SalesOrderProductPicker.tsx", import.meta.url),
      "utf8",
    );
    assert.equal(source.includes("<form"), false);
    assert.match(source, /type="button"[\s\S]*Search/);
    assert.match(source, /shouldSearchProductsOnKey/);
    assert.match(source, /event\.preventDefault\(\)/);
    assert.match(source, /event\.stopPropagation\(\)/);
  });
});
