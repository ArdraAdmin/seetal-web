"use client";

import { Plus } from "lucide-react";

export function AddRecordButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand bg-brand text-ink hover:bg-brand-dark hover:text-white"
    >
      <Plus className="h-4 w-4" strokeWidth={2} />
    </button>
  );
}
