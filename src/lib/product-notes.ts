export const PRODUCT_NOTES_MAX = 2000;

export function normalizeProductNotes(value: unknown) {
  return String(value ?? "").trim();
}

export function notesFromProduct(product?: { notes?: unknown } | null) {
  return String(product?.notes ?? "");
}

export function productNotesError(value: unknown) {
  const notes = normalizeProductNotes(value);
  if (notes.length > PRODUCT_NOTES_MAX) return "Notes are too long";
  return null;
}
