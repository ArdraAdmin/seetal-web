"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  RecordPager,
  SecondaryButton,
  TextField,
} from "@/components/ui";
import {
  activityLogHome,
  activityResultLabel,
  activitySourceLabel,
  canViewActivityLog,
  type ActivityLogFilters,
  type ActivityLogItem,
} from "@/lib/activity-log";
import { fetchActivityLog } from "@/lib/activity-log-api";
import { formatOrderPlacedLabel } from "@/lib/warehouse";

const PAGE_SIZE = 50;
const ROLES = ["Admin", "Sales", "Warehouse", "Supervisor", "LabelChecker", "Driver"];

export function ActivityLogScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = canViewActivityLog(user);
  const [filters, setFilters] = useState<ActivityLogFilters>({ page: 1 });
  const [draft, setDraft] = useState<ActivityLogFilters>({});
  const [items, setItems] = useState<ActivityLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ActivityLogItem | null>(null);

  useEffect(() => {
    if (!user) return;
    if (!allowed) router.replace(activityLogHome(pathname));
  }, [allowed, pathname, router, user]);

  const load = useCallback(async () => {
    if (!allowed) return;
    try {
      const data = await fetchActivityLog(filters);
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(Number(data.total) || 0);
      setHasNext(data.hasNext === true);
      setError(null);
    } catch (err) {
      setItems([]);
      setTotal(0);
      setHasNext(false);
      setError(err instanceof Error ? err.message : "Unable to load the activity log");
    } finally {
      setLoading(false);
    }
  }, [allowed, filters]);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    void fetchActivityLog(filters)
      .then((data) => {
        if (cancelled) return;
        setItems(Array.isArray(data.items) ? data.items : []);
        setTotal(Number(data.total) || 0);
        setHasNext(data.hasNext === true);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setItems([]);
        setTotal(0);
        setHasNext(false);
        setError(err instanceof Error ? err.message : "Unable to load the activity log");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [allowed, filters]);

  if (!user || !allowed) {
    return <LoadingState label="Checking access…" />;
  }

  const page = filters.page && filters.page > 0 ? filters.page : 1;
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(page * PAGE_SIZE, total);

  return (
    <div>
      <PageHeader
        title="Activity log"
        subtitle="Logins and every create, update, delete, and order from the website and the app."
        actions={
          <SecondaryButton
            type="button"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              void load();
            }}
          >
            Refresh
          </SecondaryButton>
        }
      />

      <Card className="mb-4">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            setSelected(null);
            setLoading(true);
            setFilters({ ...draft, page: 1 });
          }}
        >
          <TextField
            label="Person"
            value={draft.person || ""}
            onChange={(event) => setDraft((prev) => ({ ...prev, person: event.target.value }))}
            placeholder="Name or email"
          />
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Role</span>
            <select
              className="min-h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
              value={draft.role || ""}
              onChange={(event) => setDraft((prev) => ({ ...prev, role: event.target.value }))}
            >
              <option value="">All roles</option>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Source</span>
            <select
              className="min-h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
              value={draft.source || ""}
              onChange={(event) => setDraft((prev) => ({ ...prev, source: event.target.value }))}
            >
              <option value="">Web and app</option>
              <option value="web">Web</option>
              <option value="app">App</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Result</span>
            <select
              className="min-h-10 w-full rounded-lg border border-line bg-white px-3 text-sm"
              value={draft.success || ""}
              onChange={(event) => setDraft((prev) => ({ ...prev, success: event.target.value }))}
            >
              <option value="">All results</option>
              <option value="true">Succeeded</option>
              <option value="false">Failed</option>
            </select>
          </label>
          <TextField
            label="From"
            type="date"
            value={draft.from || ""}
            onChange={(event) => setDraft((prev) => ({ ...prev, from: event.target.value }))}
          />
          <TextField
            label="To"
            type="date"
            value={draft.to || ""}
            onChange={(event) => setDraft((prev) => ({ ...prev, to: event.target.value }))}
          />
          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="min-h-10 rounded-lg border border-brand bg-brand px-4 py-2 text-sm font-medium text-ink hover:bg-brand-dark hover:text-white"
            >
              Apply filters
            </button>
            <SecondaryButton
              type="button"
              onClick={() => {
                setDraft({});
                setSelected(null);
                setLoading(true);
                setFilters({ page: 1 });
              }}
            >
              Clear
            </SecondaryButton>
          </div>
        </form>
      </Card>

      {loading ? <LoadingState label="Loading activity…" /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="No activity yet"
          description="Logins and changes will appear here as people use the website and the app."
        />
      ) : null}

      {!loading && !error && items.length > 0 ? (
        <Card className="overflow-x-auto p-0">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-line bg-[#f7f5f0] text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">Who</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Result</th>
                <th className="px-4 py-3 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr
                  key={row.id}
                  className="cursor-pointer border-b border-line last:border-0 hover:bg-[#f7f5f0]"
                  onClick={() => setSelected(row)}
                >
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatOrderPlacedLabel(row.createdAt) || "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{row.actorName || "Unknown"}</div>
                    <div className="text-xs text-slate-500">{row.actorEmail || "—"}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.actorRole || "—"}</td>
                  <td className="px-4 py-3 text-slate-700">{row.action.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3 text-slate-600">{activitySourceLabel(row.source)}</td>
                  <td className="px-4 py-3">
                    <span className={row.success ? "text-emerald-700" : "text-red-700"}>
                      {activityResultLabel(row.success)}
                    </span>
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-slate-600">{row.summary || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-3">
            <RecordPager
              page={page}
              hasNext={hasNext}
              loading={loading}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              pageSize={PAGE_SIZE}
              onPage={(next) => {
                setSelected(null);
                setLoading(true);
                setFilters((prev) => ({ ...prev, page: next }));
              }}
            />
          </div>
        </Card>
      ) : null}

      {selected ? (
        <Card className="mt-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-ink">{selected.summary || selected.action}</p>
              <p className="mt-1 text-xs text-slate-500">
                {formatOrderPlacedLabel(selected.createdAt)} · {selected.method} {selected.path}
              </p>
            </div>
            <SecondaryButton type="button" onClick={() => setSelected(null)}>
              Close
            </SecondaryButton>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Who</dt>
              <dd>{selected.actorName || "Unknown"} ({selected.actorEmail || "no email"})</dd>
            </div>
            <div>
              <dt className="text-slate-500">Role</dt>
              <dd>{selected.actorRole || "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Source</dt>
              <dd>{activitySourceLabel(selected.source)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Result</dt>
              <dd>
                {activityResultLabel(selected.success)} ({selected.statusCode || "—"})
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">IP</dt>
              <dd>{selected.ip || "—"}</dd>
            </div>
          </dl>
          {selected.details ? (
            <pre className="mt-3 overflow-x-auto rounded-lg bg-[#f7f5f0] p-3 text-xs text-slate-700">
              {JSON.stringify(selected.details, null, 2)}
            </pre>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
