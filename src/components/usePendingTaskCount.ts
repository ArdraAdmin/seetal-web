"use client";

import { useEffect, useState } from "react";
import { TASKS_CHANGED_EVENT } from "@/lib/task-events";
import { listTasks } from "@/lib/tasks-api";
import type { TaskSide } from "@/lib/tasks";

/** Pending tasks on the tasks page this sidebar opens. */
export function usePendingTaskCount(enabled: boolean, side?: TaskSide) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }
    let cancelled = false;

    async function refresh() {
      if (document.visibilityState === "hidden") return;
      try {
        const data = await listTasks({
          status: "pending",
          ...(side ? { side } : {}),
        });
        if (!cancelled) setCount(data.tasks.length);
      } catch {
        // Keep the last count so a failed refresh does not hide a known queue.
      }
    }

    function onVisible() {
      if (document.visibilityState === "visible") void refresh();
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    window.addEventListener(TASKS_CHANGED_EVENT, refresh);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(TASKS_CHANGED_EVENT, refresh);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, side]);

  return count;
}
