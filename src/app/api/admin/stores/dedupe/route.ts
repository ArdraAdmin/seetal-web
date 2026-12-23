import {
  isStoreDbUnconfigured,
  removeDuplicateStores,
  storeError,
} from "@/lib/server/stores";
import { ingestWebActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token =
    req.headers.get("authorization") || req.headers.get("Authorization");
  try {
    const result = await removeDuplicateStores(token);
    await ingestWebActivity(req, {
      action: "dedupe_stores",
      method: "POST",
      path: "/api/admin/stores/dedupe",
      summary: "Removed duplicate stores",
    });
    return Response.json(result);
  } catch (error) {
    if (isStoreDbUnconfigured(error)) {
      return new Response(
        "Removing duplicate stores needs a database connection on this server",
        { status: 400 },
      );
    }
    return storeError(error);
  }
}
