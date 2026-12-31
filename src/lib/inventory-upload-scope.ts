import type { CategoryCompanyKey, CategoryGroup } from "./categories";

export interface UploadCompanyRecord {
  _id: string;
  name?: string;
  prefix?: string;
}

export interface UploadCompanyRow {
  itemRef: string;
  company: string;
}

function normalizeMatch(value: string) {
  return value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
}

function normalizeItemRef(ref: string) {
  return String(ref || "")
    .trim()
    .replace(/^'+/, "");
}

function categoryCompany(value: unknown): CategoryCompanyKey {
  const key = String(value ?? "")
    .trim()
    .toLowerCase();
  return key === "shlaxmi" || key === "sarvah" ? key : "stl";
}

export function matchUploadCompany(
  value: string,
  companies: UploadCompanyRecord[],
) {
  const want = normalizeMatch(value);
  if (!want) return null;
  return (
    companies.find((company) => {
      const name = normalizeMatch(company.name || "");
      const prefix = normalizeMatch(company.prefix || "");
      return (
        want === name ||
        want === prefix ||
        name.includes(want) ||
        want.includes(name)
      );
    }) || null
  );
}

export function categoriesForUploadCompany(
  groups: CategoryGroup[],
  companyKey: CategoryCompanyKey | null,
) {
  if (!companyKey) return groups;
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => categoryCompany(item.company) === companyKey,
      ),
    }))
    .filter((group) => group.items.length > 0);
}

export function isShmpUploadCompany(company: UploadCompanyRecord | null) {
  if (!company) return false;
  const tokens = [company.name, company.prefix]
    .map((value) =>
      String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, ""),
    )
    .filter(Boolean);
  return tokens.some((token) => token.includes("shmp") && !token.includes("sarvah"));
}

export function uploadCompanyKey(company: UploadCompanyRecord | null) {
  if (!company) return null;
  const tokens = [company.name, company.prefix]
    .map((value) => normalizeMatch(String(value || "")))
    .filter(Boolean);
  if (tokens.some((token) => token === "sarvah" || token.includes("sarvah"))) {
    return "sarvah";
  }
  if (
    tokens.some(
      (token) =>
        token === "shlaxmi" ||
        token === "shlakshmi" ||
        token.includes("shlaxmi") ||
        token.includes("shlakshmi"),
    )
  ) {
    return "shlaxmi";
  }
  if (tokens.some((token) => token === "stlarchive" || token === "archived")) {
    return null;
  }
  if (tokens.some((token) => token === "stl" || token.startsWith("stl"))) {
    return "stl";
  }
  return null;
}

export function existingUploadKey(
  companyId: string | undefined,
  itemRef: string,
) {
  return `${String(companyId || "").trim()}::${normalizeItemRef(itemRef)}`;
}

export function resolveUploadRowCompany(
  row: UploadCompanyRow,
  companies: UploadCompanyRecord[],
  forcedCompany?: UploadCompanyRecord | null,
) {
  if (forcedCompany) {
    if (isShmpUploadCompany(forcedCompany)) {
      return {
        company: null,
        error: `${row.itemRef}: SHMP inventory is uploaded from SHMP`,
      };
    }
    if (row.company.trim()) {
      const named = matchUploadCompany(row.company, companies);
      if (named && named._id !== forcedCompany._id) {
        return {
          company: null,
          error: `${row.itemRef}: company ${row.company} does not match ${forcedCompany.name || "this inventory"}`,
        };
      }
    }
    return { company: forcedCompany, error: "" };
  }
  const company = matchUploadCompany(row.company, companies);
  if (!company) {
    return {
      company: null,
      error: `${row.itemRef}: company not found — ${row.company || "(blank)"}`,
    };
  }
  if (isShmpUploadCompany(company)) {
    return {
      company: null,
      error: `${row.itemRef}: SHMP inventory is uploaded from SHMP`,
    };
  }
  return { company, error: "" };
}
