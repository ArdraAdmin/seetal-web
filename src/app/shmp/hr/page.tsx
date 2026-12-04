"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteHrStaff,
  getHrStaff,
  updateHrStaffShift,
  type HrStaff,
} from "@/lib/stl-features-api";
import { HR_SHIFTS, hrShiftOptionLabel, normalizeHrShift, type HrShiftId } from "@/lib/hr-shift";
import { canUpdateHrShift } from "@/lib/shmp-permissions";
import { useAuth } from "@/components/AuthProvider";
import { portalFieldVisible } from "@/lib/custom-users";
import { useToast } from "@/components/Toast";
import { HrStaffDetails } from "@/components/HrStaffDetails";
import { formatHrDate } from "@/lib/hr-profile";
import {
  hrExitReasonLabel,
  sortHrStaff,
  splitActiveHrStaff,
  type HrListSort,
} from "@/lib/hr-list";
import { formatOrderPlacedLabel } from "@/lib/warehouse";
import { HrStaffExitDialog } from "@/components/HrStaffExitDialog";
import { isSupervisor } from "@/lib/auth";
import { VISA_ALERT_DAYS, isExpiringWithinDays } from "@/lib/expiry-window";
import { addedHrStaffOnly } from "@/lib/hr-scope";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from "@/components/ui";
import { personHref } from "./shared";

type HrRow = {
  id: string;
  kind: "staff";
  name: string;
  role: string;
  joiningDate?: string | null;
  yearsOfService?: number | null;
  visaExpiry?: string;
  shift: HrShiftId | "";
  exit: {
    reason: string;
    recordedAt?: string | null;
    settlement?: { fileName: string; url?: string } | null;
  } | null;
};

function visaSoon(expiry?: string) {
  return isExpiringWithinDays(expiry, VISA_ALERT_DAYS);
}

function staffRole(row: HrStaff) {
  if (row.linkedUserId && row.role && row.role !== "Staff") return row.role;
  return "Staff";
}

export default function ShmpHrPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useAuth();
  const supervisor = isSupervisor(user);
  const canEditShift = canUpdateHrShift(user);
  const show = (fieldId: string) =>
    portalFieldVisible(user?.customAccess, "shmp", "hr", fieldId);
  const [staff, setStaff] = useState<HrRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<HrListSort>("name");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [exitOpen, setExitOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError(null);
    try {
      const hr = await getHrStaff(user.id, { scope: "shmp" });
      const rows: HrRow[] = addedHrStaffOnly(hr.staff || []).map((row) => ({
        id: row.id,
        kind: "staff" as const,
        name: row.hrProfile?.visaName || row.name,
        role: staffRole(row),
        joiningDate: row.joiningDate,
        yearsOfService: row.yearsOfService,
        visaExpiry: row.hrProfile?.visaExpiry,
        shift: normalizeHrShift(row.shift),
        exit: row.exit?.reason
          ? {
              reason: row.exit.reason,
              recordedAt: row.exit.recordedAt,
              settlement: row.exit.settlement
                ? {
                    fileName: row.exit.settlement.fileName,
                    url: row.exit.settlement.url,
                  }
                : null,
            }
          : null,
      }));
      setStaff(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load staff");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const term = q.trim().toLowerCase();
  const { activeRows, exitedRows } = useMemo(() => {
    const split = splitActiveHrStaff(staff);
    const match = (rows: HrRow[]) =>
      term ? rows.filter((s) => `${s.name} ${s.role}`.toLowerCase().includes(term)) : rows;
    return {
      activeRows: sortHrStaff(match(split.active), sort),
      exitedRows: sortHrStaff(match(split.exited), "name"),
    };
  }, [staff, term, sort]);
  const activeStaff = staff.filter((row) => !row.exit?.reason);

  async function onShift(row: HrRow, shift: HrShiftId | "") {
    if (!user?.id || !canEditShift) return;
    const previous = row.shift;
    setStaff((current) =>
      current.map((person) => (person.id === row.id ? { ...person, shift } : person)),
    );
    try {
      await updateHrStaffShift(user.id, row.id, shift);
    } catch (err) {
      setStaff((current) =>
        current.map((person) =>
          person.id === row.id ? { ...person, shift: previous } : person,
        ),
      );
      toast(err instanceof Error ? err.message : "Could not save shift", "error");
    }
  }

  async function onDeleteStaff(row: HrRow) {
    if (row.kind !== "staff" || !user?.id) return;
    if (!confirm(`Remove ${row.name} from staff?`)) return;
    setDeletingId(row.id);
    try {
      await deleteHrStaff(user.id, row.id);
      toast("Staff record removed", "success");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="HR"
        subtitle="Joined date, years of service, and visa expiry for staff you add here."
        actions={
          <div className="flex flex-wrap gap-2">
            {!supervisor ? (
              <PrimaryButton type="button" onClick={() => router.push("/shmp/hr/staff/new")}>
                Add staff
              </PrimaryButton>
            ) : null}
            {!supervisor ? (
              <SecondaryButton
                type="button"
                disabled={loading || activeStaff.length === 0}
                onClick={() => setExitOpen(true)}
              >
                Record exit
              </SecondaryButton>
            ) : null}
            {!supervisor && show("salary") ? (
              <SecondaryButton type="button" onClick={() => router.push("/shmp/hr/payroll")}>
                Payroll
              </SecondaryButton>
            ) : null}
            <SecondaryButton type="button" disabled={loading} onClick={() => void load()}>
              Refresh
            </SecondaryButton>
          </div>
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <TextField
            label="Search"
            placeholder="Name or role"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <label className="block space-y-1.5">
          <span className="text-[13px] font-medium text-slate-700">Sort</span>
          <select
            className="min-h-10 rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            value={sort}
            onChange={(event) => setSort(event.target.value as HrListSort)}
          >
            <option value="name">Alphabetical</option>
            <option value="oldest">Oldest employee</option>
            <option value="visa">Visa expiry</option>
          </select>
        </label>
      </div>
      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : staff.length === 0 ? (
        <EmptyState
          title="No staff yet"
          description="Add a staff member to show their joined date, years of service, and visa expiry."
        />
      ) : (
        <div className="space-y-8">
        {activeRows.length === 0 ? (
          <EmptyState title={term ? "No matching staff" : "No active staff"} />
        ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-[#f7f5f0] text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2">No.</th>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Role</th>
                <th className="px-4 py-2">Shift</th>
                <th className="px-4 py-2">Joined</th>
                <th className="px-4 py-2 text-right">Years</th>
                {show("visa") ? <th className="px-4 py-2">Visa expiry</th> : null}
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {activeRows.map((s, index) => (
                <tr key={`${s.kind}-${s.id}`}>
                  <td className="px-4 py-2 tabular-nums text-slate-500">{index + 1}</td>
                  <td className="px-4 py-2">
                    {supervisor ? (
                      <span className="font-medium text-ink">{s.name}</span>
                    ) : (
                      <button
                        type="button"
                        className="text-left font-medium text-brand-dark underline"
                        onClick={() => setViewingId(s.id)}
                      >
                        {s.name}
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-2">{s.role}</td>
                  <td className="px-4 py-2">
                    <select
                      aria-label={`Shift for ${s.name}`}
                      className="min-h-10 w-full min-w-52 rounded-lg border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-[#f7f5f0]"
                      value={s.shift}
                      disabled={!canEditShift}
                      onChange={(event) =>
                        void onShift(s, event.target.value as HrShiftId | "")
                      }
                    >
                      <option value="">Select shift</option>
                      {HR_SHIFTS.map((shift) => (
                        <option key={shift.id} value={shift.id}>
                          {hrShiftOptionLabel(shift.id)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-2">{formatHrDate(s.joiningDate)}</td>
                  <td className="px-4 py-2 text-right">{s.yearsOfService ?? "-"}</td>
                  {show("visa") ? (
                  <td
                    className={`px-4 py-2 ${visaSoon(s.visaExpiry) ? "font-medium text-red-700" : ""}`}
                  >
                    {formatHrDate(s.visaExpiry)}
                  </td>
                  ) : null}
                  <td className="px-4 py-2 text-right">
                    <div className="flex justify-end gap-3">
                      {!supervisor ? (
                        <Link
                          href={personHref(s.kind, s.id)}
                          className="font-medium text-brand-dark underline"
                        >
                          Edit
                        </Link>
                      ) : null}
                      {s.kind === "staff" && !supervisor ? (
                        <button
                          type="button"
                          className="font-medium text-red-700 underline disabled:opacity-50"
                          disabled={deletingId === s.id}
                          onClick={() => void onDeleteStaff(s)}
                        >
                          {deletingId === s.id ? "Removing…" : "Delete"}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        {staff.some((row) => row.exit?.reason) ? (
          <section>
            <h2 className="mb-3 text-sm font-semibold text-ink">Exited staff</h2>
            {exitedRows.length === 0 ? (
              <EmptyState title="No matching exited staff" />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-[#f7f5f0] text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2">No.</th>
                      <th className="px-4 py-2">Name</th>
                      <th className="px-4 py-2">Reason</th>
                      <th className="px-4 py-2">Recorded</th>
                      <th className="px-4 py-2">Settlement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {exitedRows.map((s, index) => (
                      <tr key={`exit-${s.id}`}>
                        <td className="px-4 py-2 tabular-nums text-slate-500">{index + 1}</td>
                        <td className="px-4 py-2">
                          {supervisor ? (
                            <span className="font-medium text-ink">{s.name}</span>
                          ) : (
                            <button
                              type="button"
                              className="text-left font-medium text-brand-dark underline"
                              onClick={() => setViewingId(s.id)}
                            >
                              {s.name}
                            </button>
                          )}
                        </td>
                        <td className="px-4 py-2">{hrExitReasonLabel(s.exit?.reason)}</td>
                        <td className="px-4 py-2">
                          {formatOrderPlacedLabel(s.exit?.recordedAt) || "—"}
                        </td>
                        <td className="px-4 py-2">
                          {s.exit?.settlement?.url ? (
                            <a
                              href={s.exit.settlement.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-brand-dark underline"
                            >
                              {s.exit.settlement.fileName}
                            </a>
                          ) : (
                            s.exit?.settlement?.fileName || "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : null}
        </div>
      )}
      {viewingId ? (
        <HrStaffDetails staffId={viewingId} scope="shmp" onClose={() => setViewingId(null)} />
      ) : null}
      <HrStaffExitDialog
        open={exitOpen}
        staff={activeStaff.map((row) => ({ id: row.id, name: row.name }))}
        onClose={() => setExitOpen(false)}
        onSaved={() => void load()}
      />
    </div>
  );
}
