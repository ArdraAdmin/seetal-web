import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, it } from "node:test";
import type { CategoryGroup } from "../../../lib/categories.ts";

register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const mapped = new URL("../../../" + specifier.slice(2), context.parentURL);
        try {
          return await nextResolve(mapped.href + ".ts", context);
        } catch {
          return nextResolve(mapped.href, context);
        }
      }
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        !/\\.[a-z]+$/i.test(specifier)
      ) {
        try {
          return await nextResolve(specifier + ".ts", context);
        } catch {
          return nextResolve(specifier, context);
        }
      }
      return nextResolve(specifier, context);
    }
  `)}`,
  import.meta.url,
);

const { EMPTY_FORM, buildPayload, formFromProduct } = await import(
  "./product-form-state.ts"
);

const groups: CategoryGroup[] = [
  {
    name: "Kitchen",
    masterCategoryId: "Kitchen",
    awsMasterCatDir: "",
    items: [{ _id: "sub-1", subCategory: "Mugs" }],
  },
];

function filledForm(notes: string) {
  return {
    ...EMPTY_FORM,
    itemRef: "MUG-1",
    itemName: "Mug",
    category: "Kitchen",
    subCategory: "sub-1",
    company: "company-1",
    unit: "Pcs",
    unitRatioKind: "Pcs",
    unitRatioValue: "1",
    cartonRatioKind: "Pcs/Ctn",
    cartonRatioValue: "24",
    sellingPriceUnit: "AED/Piece",
    notes,
  };
}

describe("SHMP inventory notes", () => {
  it("loads saved notes onto the edit form", () => {
    const product = {
      _id: "p1",
      itemRef: "MUG-1",
      itemName: "Mug",
      notes: "Keep dry",
    };
    assert.equal(formFromProduct(product, groups).notes, "Keep dry");
    assert.equal(
      formFromProduct({ ...product, notes: undefined }, groups).notes,
      "",
    );
  });

  it("sends trimmed notes on create and edit payloads", () => {
    const payload = buildPayload(filledForm("  Fragile  "), groups, {
      companyId: "company-1",
    });
    assert.equal(payload.ok, true);
    if (payload.ok) assert.equal(payload.data.notes, "Fragile");
  });

  it("sends a blank notes value so an edit can clear saved notes", () => {
    const payload = buildPayload(filledForm("   "), groups, {
      companyId: "company-1",
    });
    assert.equal(payload.ok, true);
    if (payload.ok) assert.equal(payload.data.notes, "");
  });

  it("rejects notes that are too long", () => {
    const payload = buildPayload(filledForm("a".repeat(2001)), groups, {
      companyId: "company-1",
    });
    assert.equal(payload.ok, false);
    if (!payload.ok) assert.equal(payload.error, "Notes are too long");
  });
});
