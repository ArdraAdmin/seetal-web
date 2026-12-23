import {
  isStoreDbUnconfigured,
  proxyUpdateStoreRecord,
  storeError,
  updateStoreRecord,
} from "@/lib/server/stores";
import { ingestWebActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token =
    req.headers.get("authorization") || req.headers.get("Authorization");
  const body = await req.json();
  try {
    await updateStoreRecord(token, body);
    await ingestWebActivity(req, {
      action: "update_store",
      method: "POST",
      path: "/api/admin/stores/edit",
      summary: "Updated a store",
      details: body && typeof body === "object" ? (body as Record<string, unknown>) : undefined,
    });
    return new Response("Store updated", { status: 200 });
  } catch (error) {
    if (isStoreDbUnconfigured(error)) {
      return proxyUpdateStoreRecord(req, body);
    }
    return storeError(error);
  }
}
