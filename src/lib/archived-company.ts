function companyToken(value: unknown) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function companyTokens(company: {
  name?: string;
  prefix?: string;
} | null | undefined) {
  return [company?.name, company?.prefix].map(companyToken).filter(Boolean);
}

/** Selling company that exists only so stock transfer can park discontinued items. */
export function isArchivedCompany(company: {
  name?: string;
  prefix?: string;
} | null | undefined) {
  return companyTokens(company).some((token) => token === "archived");
}

/** Holding company for the previous STL catalogue after a full archive. */
export function isStlArchiveCompany(company: {
  name?: string;
  prefix?: string;
} | null | undefined) {
  return companyTokens(company).some((token) => token === "stlarchive");
}

/** Holding companies stay on stock transfer and out of live catalogues. */
export function isHoldingCompany(company: {
  name?: string;
  prefix?: string;
} | null | undefined) {
  return isArchivedCompany(company) || isStlArchiveCompany(company);
}
