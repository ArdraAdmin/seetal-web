/** Selling company that exists only so stock transfer can park discontinued items. */
export function isArchivedCompany(company: {
  name?: string;
  prefix?: string;
} | null | undefined) {
  return [company?.name, company?.prefix].some((value) => {
    const token = String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    return token === "archived";
  });
}
