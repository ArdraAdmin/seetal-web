"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "./AuthProvider";
import { formatDisplayDate } from "@/lib/warehouse";
import { listTasks, updateTask } from "@/lib/tasks-api";
import { taskSideLabel, tasksPageHref, type WorkTask } from "@/lib/tasks";

export function TaskTodo({ portal }: { portal: "stl" | "shmp" }) {
  const { user } = useAuth();
  const href = tasksPageHref(user, portal);
  const [tasks, setTasks] = useState<WorkTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    void listTasks({ mine: true, status: "pending", side: portal })
      .then((data) => {
        if (!cancelled) {
          setTasks(data.tasks);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTasks([]);
          setError(err instanceof Error ? err.message : "Could not load your tasks");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [portal, user?.id]);

  async function complete(task: WorkTask) {
    setBusyId(task.id);
    setError(null);
    const previous = tasks;
    setTasks((current) => (current || []).filter((row) => row.id !== task.id));
    try {
      await updateTask(task.id, { status: "done" });
    } catch (err) {
      setTasks(previous);
      setError(err instanceof Error ? err.message : "Could not update the task");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(14,58,50,0.04)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-ink">
          My tasks
          {tasks ? (
            <span className="ml-2 rounded-full bg-[#f7f5f0] px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {tasks.length}
            </span>
          ) : null}
        </h2>
        {href ? (
          <Link href={href} className="text-sm font-medium text-ink hover:text-brand">
            All tasks
          </Link>
        ) : null}
      </div>
      {tasks === null ? (
        <p className="mt-3 text-sm text-slate-500">Loading your tasks…</p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      {tasks && tasks.length === 0 && !error ? (
        <p className="mt-3 text-sm text-slate-500">No pending tasks.</p>
      ) : null}
      {tasks && tasks.length > 0 ? (
        <ul className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {tasks.map((task) => (
            <li key={task.id}>
              <label className="flex items-start gap-3 rounded-lg px-1 py-1.5 hover:bg-[#faf8f3]">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[#0e3a32]"
                  checked={false}
                  disabled={busyId === task.id}
                  aria-label={`Mark ${task.title} done`}
                  onChange={() => void complete(task)}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-ink">
                    {task.title}
                    <span className="ml-2 rounded-full bg-[#f7f5f0] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      {taskSideLabel(task.side)}
                    </span>
                  </span>
                  <span className="block text-xs text-slate-500">
                    From {task.createdBy.name}
                    {task.dueDate ? ` · Due ${formatDisplayDate(task.dueDate)}` : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
