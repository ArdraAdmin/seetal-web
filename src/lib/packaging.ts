export type PackagingKind = "carton" | "label" | "box";

export type PackagingDraft = {
  name: string;
  lengthMm: string;
  breadthMm: string;
  heightMm: string;
  ply: string;
  sellingPrice: string;
  paperType: string;
  gsm: string;
  boxType: string;
  boxSize: string;
  bladeType: string;
  supplierName: string;
  purchasePrice: string;
  quantityPurchased: string;
  purchaseDate: string;
};

export const EMPTY_PACKAGING_DRAFT: PackagingDraft = {
  name: "",
  lengthMm: "",
  breadthMm: "",
  heightMm: "",
  ply: "",
  sellingPrice: "",
  paperType: "",
  gsm: "",
  boxType: "",
  boxSize: "",
  bladeType: "",
  supplierName: "",
  purchasePrice: "",
  quantityPurchased: "",
  purchaseDate: "",
};

export const PACKAGING_KIND_META: Record<
  PackagingKind,
  { title: string; singular: string; noun: string }
> = {
  carton: { title: "Cartons", singular: "Carton", noun: "carton" },
  label: { title: "Labels", singular: "Label", noun: "label" },
  box: { title: "Boxes", singular: "Box", noun: "box" },
};

type DraftResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; error: string };

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function requiredText(value: string, label: string): Parsed<string> {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, error: `${label} is required` };
  return { ok: true, value: text };
}

function positiveNumber(value: string, label: string): Parsed<number> {
  if (value.trim() === "") return { ok: false, error: `${label} is required` };
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return { ok: false, error: `${label} must be a positive number` };
  }
  return { ok: true, value: number };
}

function money(value: string, label: string): Parsed<number> {
  if (value.trim() === "") return { ok: false, error: `${label} is required` };
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    return { ok: false, error: `${label} must be zero or more` };
  }
  return { ok: true, value: number };
}

export function validatePackagingDraft(
  kind: PackagingKind,
  draft: PackagingDraft,
  mode: "create" | "edit",
): DraftResult {
  const name = requiredText(draft.name, "Name");
  if (!name.ok) return name;
  const body: Record<string, unknown> = { name: name.value, kind };

  if (kind === "carton") {
    const length = positiveNumber(draft.lengthMm, "Length");
    if (!length.ok) return length;
    const breadth = positiveNumber(draft.breadthMm, "Breadth");
    if (!breadth.ok) return breadth;
    const height = positiveNumber(draft.heightMm, "Height");
    if (!height.ok) return height;
    const ply = requiredText(draft.ply, "Ply");
    if (!ply.ok) return ply;
    const price = money(draft.sellingPrice, "Price");
    if (!price.ok) return price;
    Object.assign(body, {
      lengthMm: length.value,
      breadthMm: breadth.value,
      heightMm: height.value,
      ply: ply.value,
      sellingPrice: price.value,
    });
  }

  if (kind === "label") {
    const paper = requiredText(draft.paperType, "Paper type");
    if (!paper.ok) return paper;
    const gsm = requiredText(draft.gsm, "GSM");
    if (!gsm.ok) return gsm;
    const length = positiveNumber(draft.lengthMm, "Length");
    if (!length.ok) return length;
    const breadth = positiveNumber(draft.breadthMm, "Breadth");
    if (!breadth.ok) return breadth;
    Object.assign(body, {
      paperType: paper.value,
      gsm: gsm.value,
      lengthMm: length.value,
      breadthMm: breadth.value,
    });
  }

  if (kind === "box") {
    const boxType = requiredText(draft.boxType, "Type");
    if (!boxType.ok) return boxType;
    const size = requiredText(draft.boxSize, "Size");
    if (!size.ok) return size;
    const gsm = requiredText(draft.gsm, "GSM");
    if (!gsm.ok) return gsm;
    const blade = requiredText(draft.bladeType, "Blade type");
    if (!blade.ok) return blade;
    Object.assign(body, {
      boxType: boxType.value,
      boxSize: size.value,
      gsm: gsm.value,
      bladeType: blade.value,
    });
  }

  if (mode === "create") {
    const supplier = draft.supplierName.trim();
    const price = draft.purchasePrice.trim();
    const quantity = draft.quantityPurchased.trim();
    if (supplier || price || quantity) {
      if (!supplier) return { ok: false, error: "Supplier name is required" };
      const purchasePrice = money(draft.purchasePrice, "Purchase price");
      if (!purchasePrice.ok) return purchasePrice;
      const purchased = positiveNumber(draft.quantityPurchased, "Quantity purchased");
      if (!purchased.ok) return purchased;
      body.supplierName = supplier;
      body.purchasePrice = purchasePrice.value;
      body.quantityPurchased = purchased.value;
      if (draft.purchaseDate.trim()) body.purchaseDate = draft.purchaseDate.trim();
    }
  }

  return { ok: true, body };
}

export function packagingSpecSummary(item: {
  kind?: string;
  lengthMm?: number;
  breadthMm?: number;
  heightMm?: number;
  ply?: string;
  paperType?: string;
  gsm?: string;
  boxType?: string;
  boxSize?: string;
  bladeType?: string;
}) {
  if (item.kind === "carton") {
    return `${item.lengthMm ?? "—"} × ${item.breadthMm ?? "—"} × ${item.heightMm ?? "—"} mm · ${item.ply || "—"}`;
  }
  if (item.kind === "label") {
    return `${item.paperType || "—"} · ${item.gsm || "—"} · ${item.lengthMm ?? "—"} × ${item.breadthMm ?? "—"} mm`;
  }
  return `${item.boxType || "—"} · ${item.boxSize || "—"} · ${item.gsm || "—"} · ${item.bladeType || "—"}`;
}

export type PackagingMapDraft = {
  itemId: string;
  quantity: string;
};

export function parsePackagingMaps(
  rows: PackagingMapDraft[],
): { ok: true; value: Array<{ itemId: string; quantity: number }> } | { ok: false; error: string } {
  const seen = new Set<string>();
  const value: Array<{ itemId: string; quantity: number }> = [];
  for (const row of rows) {
    const itemId = row.itemId.trim();
    if (!itemId) return { ok: false, error: "Choose a carton, label, or box" };
    if (seen.has(itemId)) {
      return { ok: false, error: "Each packaging item can only be mapped once" };
    }
    seen.add(itemId);
    const quantity = Number(row.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, error: "Quantity per carton must be a positive number" };
    }
    value.push({ itemId, quantity });
  }
  return { ok: true, value };
}

export function draftFromPackagingItem(item: {
  name?: string;
  lengthMm?: number;
  breadthMm?: number;
  heightMm?: number;
  ply?: string;
  sellingPrice?: number;
  paperType?: string;
  gsm?: string;
  boxType?: string;
  boxSize?: string;
  bladeType?: string;
}): PackagingDraft {
  return {
    ...EMPTY_PACKAGING_DRAFT,
    name: item.name || "",
    lengthMm: item.lengthMm == null ? "" : String(item.lengthMm),
    breadthMm: item.breadthMm == null ? "" : String(item.breadthMm),
    heightMm: item.heightMm == null ? "" : String(item.heightMm),
    ply: item.ply || "",
    sellingPrice: item.sellingPrice == null ? "" : String(item.sellingPrice),
    paperType: item.paperType || "",
    gsm: item.gsm || "",
    boxType: item.boxType || "",
    boxSize: item.boxSize || "",
    bladeType: item.bladeType || "",
  };
}
