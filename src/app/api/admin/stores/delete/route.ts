import {
  deleteStoreRecord,
  isStoreDbUnconfigured,
  proxyDeleteStoreRecord,
  storeError,
} from "@/lib/server/stores";
import { ingestWebActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token =
    req.headers.get("authorization") || req.headers.get("Authorization");
  const body = (await req.json()) as { storeId?: string };
  try {
    const result = await deleteStoreRecord(token, body.storeId);
    await ingestWebActivity(req, {
      action: "delete_store",
      method: "POST",
      path: "/api/admin/stores/delete",
      summary: body.storeId ? `Deleted store ${body.storeId}` : "Deleted a store",
      details: { storeId: body.storeId },
    });
    return Response.json(result);
  } catch (error) {
    if (isStoreDbUnconfigured(error)) {
      return proxyDeleteStoreRecord(req, body.storeId);
    }
    return storeError(error);
  }
}
