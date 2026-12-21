/** Companies a store can be sold under. Keys match the sales workspace. */
export const STORE_COMPANY_KEYS = ["shmp", "stl", "sarvah", "shlaxmi"] as const;

export type StoreCompanyKey = (typeof STORE_COMPANY_KEYS)[number];

export const STORE_COMPANY_OPTIONS: { key: StoreCompanyKey; label: string }[] = [
  { key: "shmp", label: "SHMP" },
  { key: "stl", label: "Seetal" },
  { key: "sarvah", label: "Sarvah" },
  { key: "shlaxmi", label: "SH Lakshmi" },
];

const SELLING_KEYS: StoreCompanyKey[] = ["stl", "sarvah", "shlaxmi"];

export function isStoreCompanyKey(value: string): value is StoreCompanyKey {
  return (STORE_COMPANY_KEYS as readonly string[]).includes(value);
}

function canonical(keys: string[]): StoreCompanyKey[] {
  const selected = new Set(keys);
  return STORE_COMPANY_KEYS.filter((key) => selected.has(key));
}

/** null when the request did not include a company list. */
export function parseStoreCompanies(value: unknown): StoreCompanyKey[] | null {
  if (value == null || value === "") return null;
  let raw: unknown = value;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      raw = JSON.parse(trimmed);
    } catch {
      raw = trimmed.split(",");
    }
  }
  if (!Array.isArray(raw)) return null;
  const keys: string[] = [];
  for (const item of raw) {
    const key = String(item || "").trim().toLowerCase();
    if (isStoreCompanyKey(key) && !keys.includes(key)) keys.push(key);
  }
  return canonical(keys);
}

export function companiesFromStore(doc: {
  companies?: unknown;
  environment?: unknown;
} | null | undefined): StoreCompanyKey[] {
  const explicit = parseStoreCompanies(doc?.companies);
  if (explicit && explicit.length) return explicit;
  if (String(doc?.environment || "") === "shmp") return ["shmp"];
  return [...SELLING_KEYS];
}

/** True when the store is sold only under SHMP. Shared stores stay visible to selling companies. */
export function isShmpOnlyStore(doc: {
  companies?: unknown;
  environment?: unknown;
} | null | undefined) {
  const companies = companiesFromStore(doc);
  return companies.length === 1 && companies[0] === "shmp";
}

export function formatStoreCompanyLabels(doc: {
  companies?: unknown;
  environment?: unknown;
} | null | undefined) {
  const labels = new Map(STORE_COMPANY_OPTIONS.map((option) => [option.key, option.label]));
  return companiesFromStore(doc)
    .map((key) => labels.get(key) || key)
    .join(", ");
}

function missingCompaniesClause() {
  return {
    $or: [
      { companies: { $exists: false } },
      { companies: null },
      { companies: { $size: 0 } },
    ],
  };
}

export function companyStoresMatch(key: StoreCompanyKey) {
  if (key === "shmp") {
    return {
      $or: [
        { companies: "shmp" },
        { $and: [{ environment: "shmp" }, missingCompaniesClause()] },
      ],
    };
  }
  return {
    $or: [
      { companies: key },
      {
        $and: [{ environment: { $ne: "shmp" } }, missingCompaniesClause()],
      },
    ],
  };
}

export function sellingStoresMatch() {
  return {
    $or: [
      { companies: { $in: [...SELLING_KEYS] } },
      {
        $and: [{ environment: { $ne: "shmp" } }, missingCompaniesClause()],
      },
    ],
  };
}

export function andStoreMatch(
  visibility: Record<string, unknown>,
  extra: Record<string, unknown>,
) {
  if (!extra || Object.keys(extra).length === 0) return visibility;
  return { $and: [visibility, extra] };
}
