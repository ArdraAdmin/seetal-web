"use client";

import { useEffect, useRef, useState } from "react";
import { SelectField } from "@/components/StlFeatureUi";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { FieldLabel, PrimaryButton, SecondaryButton } from "@/components/ui";
import { HR_EXIT_REASONS, type HrExitReason } from "@/lib/hr-list";
import { recordHrStaffExit, uploadHrFile, type HrFileRef } from "@/lib/stl-features-api";

export function HrStaffExitDialog({
  open,
  staff,
  onClose,
  onSaved,
}: {
  open: boolean;
  staff: Array<{ id: string; name: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [staffId, setStaffId] = useState("");
  const [reason, setReason] = useState<HrExitReason | "">("");
  const [file, setFile] = useState<HrFileRef | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setStaffId(staff[0]?.id || "");
      setReason("");
      setFile(null);
      setError(null);
    }
    wasOpen.current = open;
  }, [open, staff]);

  if (!open) return null;

  async function onUpload(selected: File) {
    if (!user?.id) return;
    setUploading(true);
    setError(null);
    try {
      const saved = await uploadHrFile(user.id, selected);
      setFile(saved);
    } catch (err) {
      setFile(null);
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!user?.id) return;
    if (!staffId) {
      setError("Choose a staff member");
      return;
    }
    if (!reason) {
      setError("Choose why this person left");
      return;
    }
    if (!file?.key) {
      setError("Upload the settlement document");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await recordHrStaffExit(user.id, staffId, { reason, settlement: file });
      toast("Settlement saved", "success");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the settlement");
    } finally {
      setSaving(false);
    }
  }

  const busy = uploading || saving;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <form
        role="dialog"
        aria-labelledby="hr-exit-title"
        className="w-full max-w-md rounded-xl border border-line bg-white p-5 shadow-lg"
        onSubmit={(event) => void onSubmit(event)}
      >
        <h2 id="hr-exit-title" className="text-base font-semibold text-ink">
          Record exit
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose the person, why they left, and upload the settlement. They move to Exited staff.
        </p>
        <div className="mt-4 space-y-4">
          <SelectField
            label="Staff"
            required
            value={staffId}
            disabled={busy || staff.length === 0}
            onChange={(event) => setStaffId(event.target.value)}
          >
            {staff.length === 0 ? <option value="">No active staff</option> : null}
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Reason"
            required
            value={reason}
            disabled={busy}
            onChange={(event) => setReason(event.target.value as HrExitReason | "")}
          >
            <option value="">Select a reason</option>
            {HR_EXIT_REASONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </SelectField>
          <div className="space-y-1.5">
            <FieldLabel label="Settlement document" required />
            {file ? (
              <p className="text-sm font-medium text-ink">{file.fileName}</p>
            ) : null}
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
              disabled={busy}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium"
              onChange={(event) => {
                const selected = event.target.files?.[0];
                event.target.value = "";
                if (selected) void onUpload(selected);
              }}
            />
            {uploading ? <p className="text-xs text-slate-500">Uploading…</p> : null}
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <SecondaryButton type="button" disabled={saving} onClick={onClose}>
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit" disabled={busy || staff.length === 0}>
            {saving ? "Saving…" : "Save settlement"}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
}
