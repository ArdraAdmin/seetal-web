import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PRODUCT_NOTES_MAX,
  notesFromProduct,
  normalizeProductNotes,
  productNotesError,
} from "./product-notes.ts";

describe("product notes", () => {
  it("trims notes and treats blanks as empty", () => {
    assert.equal(normalizeProductNotes("  Handle with care  "), "Handle with care");
    assert.equal(normalizeProductNotes("   "), "");
    assert.equal(normalizeProductNotes(undefined), "");
    assert.equal(normalizeProductNotes(null), "");
  });

  it("accepts notes at the maximum length", () => {
    const notes = "a".repeat(PRODUCT_NOTES_MAX);
    assert.equal(productNotesError(notes), null);
    assert.equal(normalizeProductNotes(notes), notes);
  });

  it("rejects notes that are too long", () => {
    assert.equal(
      productNotesError("a".repeat(PRODUCT_NOTES_MAX + 1)),
      "Notes are too long",
    );
  });

  it("loads saved notes for the edit form", () => {
    assert.equal(notesFromProduct({ notes: "Keep dry" }), "Keep dry");
    assert.equal(notesFromProduct({}), "");
  });
});
