import {
  isStoreDbUnconfigured,
  setStoreSalesPeople,
  storeError,
} from "@/lib/server/stores";
import { ingestWebActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token =
    req.headers.get("authorization") || req.headers.get("Authorization");
  const body = await req.json();
  try {
    await setStoreSalesPeople(token, body);
    await ingestWebActivity(req, {
      action: "update_store_access",
      method: "POST",
      path: "/api/admin/stores/access",
      summary: "Updated store salesman access",
      details: body && typeof body === "object" ? (body as Record<string, unknown>) : undefined,
    });
    return new Response("Store access updated", { status: 200 });
  } catch (error) {
    if (isStoreDbUnconfigured(error)) {
      return new Response("Database is not configured", { status: 400 });
    }
    return storeError(error);
  }
}
