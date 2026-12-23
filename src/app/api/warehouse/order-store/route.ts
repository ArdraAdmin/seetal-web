import {
  changeOrderStore,
  isStoreDbUnconfigured,
  proxyChangeOrderStore,
  storeError,
} from "@/lib/server/stores";
import { ingestWebActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const token =
    req.headers.get("authorization") || req.headers.get("Authorization");
  const body = (await req.json()) as {
    orderId?: string;
    storeId?: string;
    userId?: string;
  };
  try {
    const result = await changeOrderStore(token, body.orderId, body.storeId);
    await ingestWebActivity(req, {
      action: "change_order_store",
      method: "POST",
      path: "/api/warehouse/order-store",
      summary: "Changed the store on an order",
      details: { orderId: body.orderId, storeId: body.storeId },
    });
    return Response.json(result);
  } catch (error) {
    if (isStoreDbUnconfigured(error)) {
      return proxyChangeOrderStore(req, body);
    }
    return storeError(error);
  }
}
