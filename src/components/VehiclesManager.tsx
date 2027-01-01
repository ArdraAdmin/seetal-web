"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  createVehicle,
  deleteVehicle,
  getVehicleExtrasMap,
  getDrivers,
  getVehicles,
} from "@/lib/api";
import type { Driver, FleetScope, Vehicle, VehicleExtras } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import { fleetActionOn, fleetRecordOn, type FleetPortal } from "@/lib/custom-users";
import { useToast } from "@/components/Toast";
import { salesMoney } from "@/lib/sales";
import { formatDisplayDate } from "@/lib/warehouse";
import { vehicleFormError } from "@/lib/vehicle-records";
import {
  photoDrafts,
  PhotoFields,
  selectedPhotoFiles,
  type PhotoDraft,
} from "@/components/PhotoFields";
import {
  documentDrafts,
  documentUploads,
  EMPTY_VEHICLE_FORM,
  SharjahPermitField,
  VehicleDocumentFields,
  VehicleProfileFields,
  type DocumentRow,
  type VehicleFormState,
} from "@/components/VehicleFormFields";
import { AddRecordButton } from "@/components/AddRecordButton";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from "@/components/ui";

function vehicleLabel(v: Vehicle) {
  return v.value == null || v.value === "" ? "Vehicle" : `#${v.value}`;
}

function extraLine(extras?: VehicleExtras) {
  if (!extras) return null;
  const bits: string[] = [];
  if (extras.purchaseYear) bits.push(`Purchased ${extras.purchaseYear}`);
  if (extras.purchaseFrom) bits.push(`from ${extras.purchaseFrom}`);
  if (extras.price != null) bits.push(salesMoney(Number(extras.price)));
  if (extras.mulkyaExpiry) {
    const expiry = formatDisplayDate(extras.mulkyaExpiry);
    if (expiry) bits.push(`Mulkya ${expiry}`);
  }
  if (extras.insurancePremium != null) {
    bits.push(`Insurance ${salesMoney(Number(extras.insurancePremium))}`);
  }
  if (extras.sharjahExpiry) {
    const expiry = formatDisplayDate(extras.sharjahExpiry);
    if (expiry) bits.push(`Sharjah ${expiry}`);
  }
  const note = String(extras.note || "").trim();
  if (note) bits.push(note.length > 80 ? `${note.slice(0, 77)}…` : note);
  const documents = extras.documents?.length ?? 0;
  if (documents === 1) bits.push("1 document");
  else if (documents > 1) bits.push(`${documents} documents`);
  const photos = extras.photos?.length ?? 0;
  if (photos === 1) bits.push("1 photograph");
  else if (photos > 1) bits.push(`${photos} photographs`);
  return bits.length ? bits.join(" · ") : null;
}

export function VehiclesManager({
  driversHref,
  vehicleHref,
  scope,
  embedded = false,
}: {
  driversHref: string;
  vehicleHref: (id: string) => string;
  scope: FleetScope;
  embedded?: boolean;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const portal: FleetPortal = scope === "shmp" ? "shmp" : "selling";
  const canRead = fleetActionOn(user?.customAccess, portal, "read");
  const canCreate = fleetActionOn(user?.customAccess, portal, "create");
  const canDelete = fleetActionOn(user?.customAccess, portal, "delete");
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [extras, setExtras] = useState<Record<string, VehicleExtras>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<VehicleFormState>(EMPTY_VEHICLE_FORM);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const [sharjahPermit, setSharjahPermit] = useState<File | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, driverList] = await Promise.all([
        getVehicles(scope),
        getDrivers(scope),
      ]);
      const list = Array.isArray(data) ? data : [];
      setVehicles(list);
      setDrivers(Array.isArray(driverList) ? driverList : []);
      try {
        const extraData = await getVehicleExtrasMap(
          list.map((v) => v._id),
          scope,
        );
        setExtras(extraData.extras || {});
      } catch {
        setExtras({});
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load vehicles");
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleVehicles = vehicles.filter((vehicle) =>
    fleetRecordOn(user?.customAccess, portal, "vehicles", vehicle._id),
  );
  const assignableDrivers = drivers.filter((driver) =>
    fleetRecordOn(user?.customAccess, portal, "drivers", driver._id),
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canCreate) return;
    const problem = vehicleFormError({
      vehicleNumber: form.number,
      driverId: form.driverId,
      purchaseYear: form.purchaseYear,
      price: form.price,
      purchaseFrom: form.purchaseFrom,
      mulkyaExpiry: form.mulkyaExpiry,
      insurancePremium: form.insurancePremium,
      sharjahExpiry: form.sharjahExpiry,
      note: form.note,
      documents: documentDrafts(documents),
      photos: photoDrafts(photos),
      sharjahPermit: sharjahPermit
        ? {
            name: sharjahPermit.name,
            type: sharjahPermit.type,
            size: sharjahPermit.size,
          }
        : null,
    });
    if (problem) {
      toast(problem, "error");
      return;
    }
    setSaving(true);
    try {
      await createVehicle({
        vehicleNumber: form.number,
        driverId: form.driverId,
        scope,
        purchaseYear: form.purchaseYear,
        price: form.price,
        purchaseFrom: form.purchaseFrom,
        mulkyaExpiry: form.mulkyaExpiry,
        insurancePremium: form.insurancePremium,
        sharjahExpiry: form.sharjahExpiry,
        note: form.note,
        documents: documentUploads(documents),
        photos: selectedPhotoFiles(photos),
        sharjahPermit,
      });
      toast("Vehicle added", "success");
      closeForm();
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }

  function closeForm() {
    setForm(EMPTY_VEHICLE_FORM);
    setDocuments([]);
    setPhotos([]);
    setSharjahPermit(null);
    setShowForm(false);
  }

  function startCreate() {
    setForm(EMPTY_VEHICLE_FORM);
    setDocuments([]);
    setPhotos([]);
    setSharjahPermit(null);
    setShowForm(true);
  }

  async function onDelete(id: string) {
    if (!canDelete) return;
    if (!confirm("Delete this vehicle?")) return;
    setDeletingId(id);
    try {
      await deleteVehicle(id, scope);
      toast("Vehicle deleted", "success");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeletingId(null);
    }
  }

  const addVehicleButton =
    canRead && canCreate ? (
      <AddRecordButton label="Add vehicle" onClick={startCreate} />
    ) : null;

  return (
    <div>
      {embedded ? (
        <div className="mb-4 flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Vehicles
          </h2>
          {addVehicleButton}
        </div>
      ) : (
        <PageHeader
          title="Vehicles"
          titleAddon={addVehicleButton}
          subtitle={
            scope === "shmp"
              ? "SHMP vehicles only. Each vehicle needs a driver from the SHMP driver list."
              : "STL vehicles only. Each vehicle needs a driver from the STL driver list."
          }
          actions={
            <div className="flex flex-wrap gap-2">
              <Link
                href={driversHref}
                className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0]"
              >
                Drivers
              </Link>
              <SecondaryButton type="button" onClick={() => void load()}>
                Refresh
              </SecondaryButton>
            </div>
          }
        />
      )}

      {!canRead ? (
        <ErrorState message="You do not have access to vehicles." />
      ) : null}

      {!canRead ? null : showForm && canCreate ? (
        <Card className="mb-5">
          <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2">
            <VehicleProfileFields
              form={form}
              drivers={assignableDrivers}
              disabled={saving}
              onChange={setForm}
            />
            <SharjahPermitField
              file={sharjahPermit}
              disabled={saving}
              onChange={setSharjahPermit}
            />
            <VehicleDocumentFields
              rows={documents}
              disabled={saving}
              onChangeRows={setDocuments}
            />
            <PhotoFields
              files={photos}
              disabled={saving}
              onChangeFiles={setPhotos}
            />
            <div className="flex flex-wrap gap-2">
              <PrimaryButton type="submit" disabled={saving}>
                {saving ? "Adding…" : "Add vehicle"}
              </PrimaryButton>
              <SecondaryButton type="button" disabled={saving} onClick={closeForm}>
                Cancel
              </SecondaryButton>
            </div>
          </form>
        </Card>
      ) : null}

      {!canRead ? null : loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : visibleVehicles.length === 0 ? (
        <EmptyState
          title={vehicles.length === 0 ? "No vehicles yet" : "No vehicles assigned"}
          description={
            vehicles.length === 0
              ? "Use the plus button to add a vehicle. Mulkya expiry and insurance premium are required."
              : "This account can only open selected vehicles, and none are assigned."
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visibleVehicles.map((v) => {
            const summary = extraLine(extras[v._id]);
            return (
              <Card key={v._id} className="flex h-full flex-col gap-3">
                <Link href={vehicleHref(v._id)} className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">
                    {vehicleLabel(v)}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {v.driverName ? `Driver: ${v.driverName}` : "No driver selected"}
                  </p>
                  {summary ? (
                    <p className="mt-1 text-sm text-slate-500">{summary}</p>
                  ) : (
                    <p className="mt-1 text-sm text-slate-400">
                      Open to add purchase details and maintenance
                    </p>
                  )}
                </Link>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={vehicleHref(v._id)}
                    className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0]"
                  >
                    Open
                  </Link>
                  {canDelete ? (
                    <SecondaryButton
                      type="button"
                      className="border-red-200 text-red-700"
                      disabled={deletingId === v._id}
                      onClick={() => void onDelete(v._id)}
                    >
                      {deletingId === v._id ? "Deleting…" : "Delete"}
                    </SecondaryButton>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
