import { isStoreCompanyKey } from "@/lib/store-companies";
import { listAssignedStoresForSalesUser, storeError } from "@/lib/server/stores";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const token =
    req.headers.get("authorization") || req.headers.get("Authorization");
  const url = new URL(req.url);
  const userId = url.searchParams.get("userId") || "";
  const includeSarvahHomes =
    url.searchParams.get("includeSarvahHomes") === "1" ||
    url.searchParams.get("includeSarvahHomes") === "true";
  const companyRaw = url.searchParams.get("company") || "";
  const company = isStoreCompanyKey(companyRaw) ? companyRaw : null;
  try {
    return Response.json(
      await listAssignedStoresForSalesUser(token, userId, {
        includeSarvahHomes,
        company,
      }),
    );
  } catch (error) {
    return storeError(error);
  }
}
