import { describeApiError } from "./api-error-message";
import { getStoredAuth } from "./auth";
import { noteRejectedSession } from "./session";
import { notifyTasksChanged } from "./task-events";
import {
  normalizeTask,
  parseTaskAssignees,
  parseTaskList,
  type TaskPerson,
  type TaskSide,
  type TaskStatus,
  type WorkTask,
} from "./tasks";

const REMOTE_API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE ?? "https://stl-api-testing.herokuapp.com"
).replace(/\/$/, "");

function apiBase(): string {
  return typeof window === "undefined" ? REMOTE_API_BASE : "/stl-api";
}

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("x-stl-client", "web");
  const user = getStoredAuth();
  const sentToken = Boolean(user?.token);
  if (user?.token) {
    headers.set("Authorization", user.token);
    headers.set("auth-token", user.token);
  }
  const res = await fetch(`${apiBase()}${path}`, {
    ...options,
    cache: "no-store",
    headers,
  });
  if (sentToken) noteRejectedSession(res.status);
  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    throw new ApiError(
      describeApiError(body, text || res.statusText || "Request failed"),
      res.status,
    );
  }
  return body as T;
}

export type TaskWrite = {
  title?: string;
  notes?: string;
  assigneeId?: string;
  dueDate?: string | null;
  status?: TaskStatus;
  side?: TaskSide;
};

export async function listTasks(
  query: { mine?: boolean; status?: TaskStatus; side?: TaskSide } = {},
) {
  const params = new URLSearchParams();
  if (query.mine) params.set("mine", "1");
  if (query.status) params.set("status", query.status);
  if (query.side) params.set("side", query.side);
  const qs = params.toString();
  return parseTaskList(await request<unknown>(`/work-tasks${qs ? `?${qs}` : ""}`));
}

export async function listTaskAssignees(side: TaskSide): Promise<TaskPerson[]> {
  return parseTaskAssignees(
    await request<unknown>(`/work-tasks/assignees?side=${encodeURIComponent(side)}`),
  );
}

export async function createTask(input: TaskWrite): Promise<WorkTask> {
  const body = await request<unknown>("/work-tasks", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const task = normalizeTask(
    body && typeof body === "object" ? (body as { task?: unknown }).task : null,
  );
  if (!task) throw new ApiError("Task could not be read", 500);
  notifyTasksChanged();
  return task;
}

export async function updateTask(id: string, input: TaskWrite): Promise<WorkTask> {
  const body = await request<unknown>(`/work-tasks/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  const task = normalizeTask(
    body && typeof body === "object" ? (body as { task?: unknown }).task : null,
  );
  if (!task) throw new ApiError("Task could not be read", 500);
  notifyTasksChanged();
  return task;
}

export async function deleteTask(id: string) {
  await request(`/work-tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
  notifyTasksChanged();
}
