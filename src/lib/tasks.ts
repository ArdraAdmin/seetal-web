import { sellingModuleVisible } from "./custom-users";
import { shmpNavVisible } from "./shmp-permissions";
import type { AuthUser } from "./types";

export type TaskStatus = "pending" | "done";
export type TaskSide = "stl" | "shmp";

export type TaskPerson = {
  id: string;
  name: string;
  email: string;
  role: string;
  roleLabel: string;
  side: string;
};

export type WorkTask = {
  id: string;
  title: string;
  notes: string;
  status: TaskStatus;
  dueDate: string | null;
  assignee: TaskPerson;
  createdBy: TaskPerson;
  side: TaskSide;
  completedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const TITLE_MAX = 160;

function text(value: unknown) {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

export function normalizeTaskPerson(value: unknown): TaskPerson | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = text(row.id).trim();
  if (!id) return null;
  return {
    id,
    name: text(row.name).trim() || "Unknown",
    email: text(row.email).trim(),
    role: text(row.role).trim(),
    roleLabel: text(row.roleLabel).trim(),
    side: text(row.side).trim(),
  };
}

export function normalizeTask(value: unknown): WorkTask | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = text(row.id).trim();
  const title = text(row.title).trim();
  const assignee = normalizeTaskPerson(row.assignee);
  const createdBy = normalizeTaskPerson(row.createdBy);
  if (!id || !title || !assignee || !createdBy) return null;
  const status = row.status === "done" ? "done" : "pending";
  const due = text(row.dueDate).trim();
  return {
    id,
    title,
    notes: text(row.notes),
    status,
    dueDate: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
    assignee,
    createdBy,
    side: row.side === "shmp" ? "shmp" : "stl",
    completedAt: text(row.completedAt).trim() || null,
    createdAt: text(row.createdAt).trim() || null,
    updatedAt: text(row.updatedAt).trim() || null,
  };
}

export function parseTaskList(body: unknown): { canManage: boolean; tasks: WorkTask[] } {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const rows = Array.isArray(record.tasks) ? record.tasks : [];
  return {
    canManage: record.canManage === true,
    tasks: rows
      .map((row) => normalizeTask(row))
      .filter((row): row is WorkTask => row !== null),
  };
}

export function parseTaskAssignees(body: unknown): TaskPerson[] {
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const rows = Array.isArray(record.users) ? record.users : [];
  return rows
    .map((row) => normalizeTaskPerson(row))
    .filter((row): row is TaskPerson => row !== null);
}

export function taskFormError(input: { title: string; assigneeId: string }) {
  const title = input.title.trim();
  if (!title) return "Title is required";
  if (title.length > TITLE_MAX) return "Title is too long";
  if (!OBJECT_ID.test(input.assigneeId.trim())) return "Choose a person";
  return null;
}

export function taskSideLabel(side: TaskSide) {
  return side === "shmp" ? "SHMP" : "Seetal";
}

export function personLine(person: TaskPerson) {
  const parts = [person.name];
  if (person.roleLabel) parts.push(person.roleLabel);
  if (person.side) parts.push(person.side);
  return parts.join(" · ");
}

/** Where this person opens the task list. Missing means the dashboard to-do is enough. */
export function tasksPageHref(
  user: Pick<AuthUser, "role" | "customAccess"> | null | undefined,
  portal: "stl" | "shmp",
) {
  if (!user) return null;
  if (portal === "shmp") {
    if (user.role === "Supervisor" || user.role === "LabelChecker") return "/shmp/tasks";
    if (user.role !== "Admin") return null;
    if (!user.customAccess || shmpNavVisible(user.customAccess, "tasks")) return "/shmp/tasks";
    return null;
  }
  if (user.role !== "Admin") return null;
  if (!user.customAccess || sellingModuleVisible(user.customAccess, "tasks")) {
    return "/admin/tasks";
  }
  return null;
}
