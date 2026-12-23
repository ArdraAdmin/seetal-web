import {
  assertVehicleNumberAvailable,
  createVehicleRecord,
  isVehicleStoreUnconfigured,
  parseVehicleExtras,
  requireVehicleUser,
} from "@/lib/server/vehicles";
import { deleteVehicleFiles, saveFleetPhoto, saveVehicleFile } from "@/lib/server/vehicle-files";
import { formText, readDocumentUploads, readPhotoUploads } from "@/lib/server/vehicle-uploads";
import { ingestWebActivity } from "@/lib/server/activity-log";

export const runtime = "nodejs";

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function errorResponse(error: unknown, fallback: string) {
  const message = error instanceof Error ? error.message : fallback;
  const status =
    message === "Not signed in"
      ? 401
      : message === "Database is not configured"
        ? 503
        : 400;
  return json({ error: message }, status);
}

export async function POST(req: Request) {
  const uploaded: string[] = [];
  try {
    requireVehicleUser(
      req.headers.get("authorization") || req.headers.get("Authorization"),
    );
    const form = await req.formData();
    const fields = parseVehicleExtras({
      vehicleNumber: formText(form, "vehicleNumber"),
      purchaseYear: formText(form, "purchaseYear"),
      price: formText(form, "price"),
      purchaseFrom: formText(form, "purchaseFrom"),
      mulkyaExpiry: formText(form, "mulkyaExpiry"),
      insurancePremium: formText(form, "insurancePremium"),
      note: formText(form, "note"),
    });
    const vehicleNumber = await assertVehicleNumberAvailable(
      formText(form, "vehicleNumber"),
    );
    const uploads = await readDocumentUploads(form);
    const photoUploads = await readPhotoUploads(form);
    const documents = [];
    for (const upload of uploads) {
      const key = await saveVehicleFile({
        buffer: upload.buffer,
        fileName: upload.fileName,
        contentType: upload.contentType,
        kind: "document",
      });
      uploaded.push(key);
      documents.push({
        name: upload.name,
        fileName: upload.fileName,
        contentType: upload.contentType,
        key,
      });
    }
    const photos = [];
    for (const upload of photoUploads) {
      const key = await saveFleetPhoto({
        buffer: upload.buffer,
        fileName: upload.fileName,
        contentType: upload.contentType,
      });
      uploaded.push(key);
      photos.push({
        fileName: upload.fileName,
        contentType: upload.contentType,
        key,
      });
    }
    const id = await createVehicleRecord({
      vehicleNumber,
      extras: fields,
      documents,
      photos,
    });
    await ingestWebActivity(req, {
      action: "create_vehicle",
      method: "POST",
      path: "/api/admin/vehicle/create",
      summary: `Created vehicle ${vehicleNumber}`,
      details: { id, vehicleNumber },
      statusCode: 201,
    });
    return json({ id }, 201);
  } catch (error) {
    try {
      await deleteVehicleFiles(uploaded);
    } catch {
      // Keep the original save error if cleanup also fails.
    }
    if (isVehicleStoreUnconfigured(error)) {
      return json({ error: "Database is not configured" }, 503);
    }
    return errorResponse(error, "Unable to add vehicle");
  }
}
