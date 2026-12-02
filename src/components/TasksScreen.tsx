"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useAuth } from "./AuthProvider";
import {
  EmptyState,
  ErrorState,
  FieldLabel,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from "./ui";
import { formatDisplayDate, formatOrderPlacedLabel } from "@/lib/warehouse";
import {
  createTask,
  deleteTask,
  listTaskAssignees,
  listTasks,
  updateTask,
} from "@/lib/tasks-api";
import {
  personLine,
  taskFormError,
  taskSideLabel,
  type TaskPerson,
  type TaskSide,
  type TaskStatus,
  type WorkTask,
} from "@/lib/tasks";

type Filter = "all" | TaskStatus;
type Dialog =
  | { kind: "create" }
  | { kind: "edit"; task: WorkTask }
  | { kind: "view"; task: WorkTask }
  | { kind: "delete"; task: WorkTask };

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "done", label: "Done" },
];

export function TasksScreen({ portal }: { portal?: TaskSide } = {}) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<WorkTask[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await listTasks(portal ? { side: portal } : {});
      setTasks(data.tasks);
      setCanManage(data.canManage);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load tasks");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [portal]);

  const visible = useMemo(
    () => (filter === "all" ? tasks : tasks.filter((task) => task.status === filter)),
    [filter, tasks],
  );

  function replaceTask(next: WorkTask) {
    setTasks((current) => {
      const without = current.filter((task) => task.id !== next.id);
      return [next, ...without].sort(taskOrder);
    });
    setDialog((current) => {
      if (!current || current.kind === "create" || current.kind === "delete") return current;
      if (current.task.id !== next.id) return current;
      return { ...current, task: next };
    });
  }

  async function markStatus(task: WorkTask, status: TaskStatus) {
    setBusyId(task.id);
    setActionError(null);
    try {
      const next = await updateTask(task.id, { status });
      replaceTask(next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update the task");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle={
          canManage && portal
            ? portal === "shmp"
              ? "Assign work to salesmen, supervisors, and custom users."
              : "Assign work to salesmen, warehouse users, and custom users."
            : "Tasks assigned to you."
        }
        actions={
          canManage && portal ? (
            <button
              type="button"
              aria-label="Add task"
              onClick={() => {
                setActionError(null);
                setDialog({ kind: "create" });
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-brand bg-brand text-ink hover:bg-brand-dark hover:text-white"
            >
              <Plus className="h-5 w-5" strokeWidth={1.75} />
            </button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`min-h-9 rounded-full px-3 text-sm font-medium ${
              filter === item.id
                ? "border border-brand bg-brand text-ink"
                : "border border-line bg-white text-slate-600 hover:bg-[#f7f5f0]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {actionError ? (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {actionError}
        </p>
      ) : null}

      {loading ? <LoadingState label="Loading tasks…" /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={() => void load()} /> : null}
      {!loading && !error && visible.length === 0 ? (
        <EmptyState
          title={tasks.length === 0 ? "No tasks yet" : "Nothing in this list"}
          description={
            tasks.length === 0
              ? canManage
                ? "Add a task and assign it to someone."
                : "Nothing is assigned to you."
              : filter === "pending"
                ? "No pending tasks."
                : "No completed tasks."
          }
        />
      ) : null}

      {!loading && !error && visible.length > 0 ? (
        <ul className="space-y-3">
          {visible.map((task) => (
            <li key={task.id} className="rounded-xl border border-line bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{task.title}</p>
                  <p className="mt-1 text-sm text-slate-500">
                    {personLine(task.assignee)}
                    {task.dueDate ? ` · Due ${formatDisplayDate(task.dueDate)}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <SideBadge side={task.side} />
                  <StatusBadge status={task.status} />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <SecondaryButton type="button" onClick={() => setDialog({ kind: "view", task })}>
                  View
                </SecondaryButton>
                {canManage ? (
                  <SecondaryButton type="button" onClick={() => setDialog({ kind: "edit", task })}>
                    Edit
                  </SecondaryButton>
                ) : null}
                {canManage ? (
                  <SecondaryButton
                    type="button"
                    onClick={() => setDialog({ kind: "delete", task })}
                  >
                    Delete
                  </SecondaryButton>
                ) : null}
                <SecondaryButton
                  type="button"
                  disabled={busyId === task.id}
                  onClick={() =>
                    void markStatus(task, task.status === "done" ? "pending" : "done")
                  }
                >
                  {task.status === "done" ? "Reopen" : "Mark done"}
                </SecondaryButton>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {dialog?.kind === "view" ? (
        <TaskView
          task={dialog.task}
          canManage={canManage}
          busy={busyId === dialog.task.id}
          onClose={() => setDialog(null)}
          onEdit={() => setDialog({ kind: "edit", task: dialog.task })}
          onDelete={() => setDialog({ kind: "delete", task: dialog.task })}
          onStatus={(status) => void markStatus(dialog.task, status)}
        />
      ) : null}

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <TaskForm
          task={dialog.kind === "edit" ? dialog.task : null}
          side={dialog.kind === "edit" ? dialog.task.side : portal || "stl"}
          selfId={user?.id || ""}
          selfName={user?.name || "Me"}
          onClose={() => setDialog(null)}
          onSaved={(task) => {
            replaceTask(task);
            setDialog(null);
          }}
        />
      ) : null}

      {dialog?.kind === "delete" ? (
        <DeleteTask
          task={dialog.task}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            setTasks((current) => current.filter((task) => task.id !== dialog.task.id));
            setDialog(null);
          }}
        />
      ) : null}
    </div>
  );
}

function taskOrder(a: WorkTask, b: WorkTask) {
  const status = Number(a.status !== "pending") - Number(b.status !== "pending");
  if (status) return status;
  const aDue = a.dueDate || "9999-99-99";
  const bDue = b.dueDate || "9999-99-99";
  if (aDue !== bDue) return aDue < bDue ? -1 : 1;
  const aCreated = a.createdAt || "";
  const bCreated = b.createdAt || "";
  return aCreated < bCreated ? 1 : aCreated > bCreated ? -1 : 0;
}

function SideBadge({ side }: { side: TaskSide }) {
  const shmp = side === "shmp";
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        shmp ? "bg-[#e7f0ee] text-[#0e3a32]" : "bg-[#fff4df] text-[#8a5a00]"
      }`}
    >
      {taskSideLabel(side)}
    </span>
  );
}

function StatusBadge({ status }: { status: TaskStatus }) {
  const done = status === "done";
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
        done ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"
      }`}
    >
      {done ? "Done" : "Pending"}
    </span>
  );
}

function TaskView({
  task,
  canManage,
  busy,
  onClose,
  onEdit,
  onDelete,
  onStatus,
}: {
  task: WorkTask;
  canManage: boolean;
  busy: boolean;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatus: (status: TaskStatus) => void;
}) {
  return (
    <DialogFrame title={task.title} onClose={onClose}>
      <dl className="space-y-3 text-sm">
        <Detail label="Side" value={taskSideLabel(task.side)} />
        <Detail label="Assigned to" value={personLine(task.assignee)} />
        <Detail label="Status" value={task.status === "done" ? "Done" : "Pending"} />
        <Detail
          label="Due"
          value={task.dueDate ? formatDisplayDate(task.dueDate) : "No due date"}
        />
        <Detail label="Notes" value={task.notes || "No notes"} />
        <Detail label="Added by" value={task.createdBy.name} />
        <Detail
          label="Added"
          value={task.createdAt ? formatOrderPlacedLabel(task.createdAt) : ""}
        />
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        <SecondaryButton
          type="button"
          disabled={busy}
          onClick={() => onStatus(task.status === "done" ? "pending" : "done")}
        >
          {task.status === "done" ? "Reopen" : "Mark done"}
        </SecondaryButton>
        {canManage ? (
          <SecondaryButton type="button" onClick={onEdit}>
            Edit
          </SecondaryButton>
        ) : null}
        {canManage ? (
          <SecondaryButton type="button" onClick={onDelete}>
            Delete
          </SecondaryButton>
        ) : null}
        <SecondaryButton type="button" onClick={onClose}>
          Close
        </SecondaryButton>
      </div>
    </DialogFrame>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-ink">{value}</dd>
    </div>
  );
}

function TaskForm({
  task,
  side,
  selfId,
  selfName,
  onClose,
  onSaved,
}: {
  task: WorkTask | null;
  side: TaskSide;
  selfId: string;
  selfName: string;
  onClose: () => void;
  onSaved: (task: WorkTask) => void;
}) {
  const [title, setTitle] = useState(task?.title || "");
  const [notes, setNotes] = useState(task?.notes || "");
  const [dueDate, setDueDate] = useState(task?.dueDate || "");
  const [status, setStatus] = useState<TaskStatus>(task?.status || "pending");
  const [assigneeId, setAssigneeId] = useState(task?.assignee.id || "");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<TaskPerson[]>([]);
  const [peopleLoading, setPeopleLoading] = useState(true);
  const [peopleError, setPeopleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listTaskAssignees(side)
      .then((rows) => {
        if (!cancelled) setPeople(rows);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPeopleError(err instanceof Error ? err.message : "Could not load people");
        }
      })
      .finally(() => {
        if (!cancelled) setPeopleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [side]);

  const selected =
    people.find((person) => person.id === assigneeId) ||
    (assigneeId && assigneeId === selfId
      ? {
          id: selfId,
          name: selfName,
          email: "",
          role: "",
          roleLabel: "",
          side: "",
        }
      : task && task.assignee.id === assigneeId
        ? task.assignee
        : null);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const rows = needle
      ? people.filter((person) =>
          `${person.name} ${person.email} ${person.roleLabel} ${person.side}`
            .toLowerCase()
            .includes(needle),
        )
      : people;
    return rows;
  }, [people, query]);

  async function save() {
    const formError = taskFormError({ title, assigneeId });
    if (formError) {
      setError(formError);
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      title: title.trim(),
      notes: notes.trim(),
      assigneeId,
      dueDate: dueDate || null,
      ...(task ? { status } : { side }),
    };
    try {
      const saved = task ? await updateTask(task.id, body) : await createTask(body);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the task");
      setSaving(false);
    }
  }

  return (
    <DialogFrame title={task ? "Edit task" : "Add task"} onClose={onClose}>
      <div className="space-y-4">
        <label className="block space-y-1.5">
          <FieldLabel label="Title" required />
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            maxLength={160}
            required
          />
        </label>
        <label className="block space-y-1.5">
          <FieldLabel label="Notes" optional />
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={4}
            maxLength={4000}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
          />
        </label>
        <div className="space-y-1.5">
          <FieldLabel label="Assign to" required />
          {selected ? (
            <p className="text-sm text-ink">{personLine(selected)}</p>
          ) : (
            <p className="text-sm text-slate-500">No one selected</p>
          )}
          <div className="flex flex-wrap gap-2">
            <SecondaryButton
              type="button"
              onClick={() => {
                if (selfId) setAssigneeId(selfId);
              }}
            >
              Assign to me
            </SecondaryButton>
          </div>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, role, or side"
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
          />
          {peopleError ? <p className="text-sm text-red-700">{peopleError}</p> : null}
          <ul className="max-h-72 overflow-y-auto rounded-lg border border-line">
            {peopleLoading ? (
              <li className="px-3 py-2 text-sm text-slate-500">Loading people…</li>
            ) : matches.length === 0 ? (
              <li className="px-3 py-2 text-sm text-slate-500">No matching people</li>
            ) : (
              matches.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => setAssigneeId(person.id)}
                    className={`block w-full px-3 py-2 text-left text-sm hover:bg-[#f7f5f0] ${
                      person.id === assigneeId ? "bg-brand/40 font-medium text-ink" : "text-ink"
                    }`}
                  >
                    {personLine(person)}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
        <label className="block space-y-1.5">
          <FieldLabel label="Due date" optional />
          <input
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
          />
        </label>
        {task ? (
          <label className="block space-y-1.5">
            <FieldLabel label="Status" />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value === "done" ? "done" : "pending")}
              className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            >
              <option value="pending">Pending</option>
              <option value="done">Done</option>
            </select>
          </label>
        ) : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <PrimaryButton type="button" disabled={saving} onClick={() => void save()}>
            {saving ? "Saving…" : task ? "Save" : "Add task"}
          </PrimaryButton>
          <SecondaryButton type="button" onClick={onClose}>
            Cancel
          </SecondaryButton>
        </div>
      </div>
    </DialogFrame>
  );
}

function DeleteTask({
  task,
  onClose,
  onDeleted,
}: {
  task: WorkTask;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteTask(task.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the task");
      setBusy(false);
    }
  }

  return (
    <DialogFrame title="Delete task" onClose={onClose}>
      <p className="text-sm text-slate-600">
        Delete “{task.title}”? This cannot be undone.
      </p>
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      <div className="mt-5 flex flex-wrap gap-2">
        <PrimaryButton type="button" disabled={busy} onClick={() => void remove()}>
          {busy ? "Deleting…" : "Delete"}
        </PrimaryButton>
        <SecondaryButton type="button" onClick={onClose}>
          Cancel
        </SecondaryButton>
      </div>
    </DialogFrame>
  );
}

function DialogFrame({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
