export const TASKS_CHANGED_EVENT = "stl-tasks-changed";

export function notifyTasksChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TASKS_CHANGED_EVENT));
}

/** Sidebar badge text. Counts above 99 stay on one line. */
export function taskCountLabel(count: number) {
  const value = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return value > 99 ? "99+" : String(value);
}
