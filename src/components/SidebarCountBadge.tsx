import { taskCountLabel } from "@/lib/task-events";

export function SidebarCountBadge({
  count,
  placement,
  collapsed = false,
}: {
  count: number;
  placement: "icon" | "inline";
  collapsed?: boolean;
}) {
  if (count <= 0) return null;
  const label = taskCountLabel(count);
  if (placement === "icon") {
    if (!collapsed) return null;
    return (
      <span className="absolute -top-2 -right-2.5 z-10 hidden h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-0.5 text-[10px] font-bold leading-none text-white lg:inline-flex">
        {label}
      </span>
    );
  }
  return (
    <span
      className={`ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold leading-none text-white ${
        collapsed ? "lg:hidden" : ""
      }`}
    >
      {label}
    </span>
  );
}
