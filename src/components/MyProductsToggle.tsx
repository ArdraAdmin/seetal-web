"use client";

export function MyProductsToggle({
  on,
  onChange,
  disabled = false,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] font-medium text-slate-700">My Products</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="My Products"
        disabled={disabled}
        onClick={() => onChange(!on)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
          on ? "bg-brand" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            on ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

export function MyProductsBadge() {
  return (
    <span className="absolute right-2 top-2 rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white">
      MP
    </span>
  );
}
