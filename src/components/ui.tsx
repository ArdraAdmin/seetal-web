"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Eye, EyeOff, Info } from "lucide-react";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center rounded-xl border border-line bg-white px-6 py-16 text-slate-500">
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
        <span className="text-sm">{label}</span>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-6 py-16 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? (
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      ) : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-line bg-white px-6 py-12 text-center">
      <p className="text-sm font-semibold text-red-800">Unable to complete request</p>
      <p className="mt-1 text-sm text-slate-600">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg border border-brand bg-brand px-4 py-2 text-sm font-medium text-ink hover:bg-brand-dark hover:text-white"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  titleAddon,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  titleAddon?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">
            {title}
          </h1>
          {titleAddon}
        </div>
        {subtitle ? (
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-line bg-white p-4 ${className}`}>
      {children}
    </div>
  );
}

export function PrimaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`min-h-10 rounded-lg border border-brand bg-brand px-4 py-2 text-sm font-medium text-ink hover:bg-brand-dark hover:text-white disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`min-h-10 rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0] disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function RecordPager({
  page,
  hasNext,
  loading = false,
  rangeStart,
  rangeEnd,
  pageSize,
  onPage,
}: {
  page: number;
  hasNext: boolean;
  loading?: boolean;
  rangeStart: number;
  rangeEnd: number;
  pageSize: number;
  onPage: (page: number) => void;
}) {
  const lastShown = hasNext ? page + 1 : page;
  const numbers: number[] = [];
  const start = Math.max(1, page - 2);
  for (let n = start; n <= lastShown; n++) numbers.push(n);
  if (numbers[0] !== 1) numbers.unshift(1);

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-500">
        Showing {rangeStart}–{rangeEnd} · {pageSize} per page
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SecondaryButton
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </SecondaryButton>
        {numbers.map((n) => (
          <button
            key={n}
            type="button"
            disabled={loading || n === page}
            onClick={() => onPage(n)}
            className={`min-h-10 min-w-10 rounded-lg px-3 text-sm font-medium ${
              n === page
                ? "border border-brand bg-brand text-ink"
                : "border border-line bg-white text-slate-700 hover:bg-[#f7f5f0]"
            }`}
          >
            {n}
          </button>
        ))}
        <SecondaryButton
          type="button"
          disabled={!hasNext || loading}
          onClick={() => onPage(page + 1)}
        >
          Next
        </SecondaryButton>
      </div>
    </div>
  );
}

function FieldHintButton({ hint }: { hint: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (rootRef.current && target && !rootRef.current.contains(target)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <span ref={rootRef} className="relative inline-flex">
      <button
        type="button"
        aria-label="Show field help"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((value) => !value);
        }}
        className="inline-flex rounded-full text-slate-400 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Info className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      </button>
      {open ? (
        <span
          id={panelId}
          role="dialog"
          aria-label="Field help"
          className="absolute left-0 top-full z-30 mt-1.5 w-64 max-w-[min(16rem,70vw)] rounded-lg border border-line bg-white px-3 py-2 text-left text-xs font-normal leading-relaxed text-slate-600 shadow-lg"
        >
          {hint}
        </span>
      ) : null}
    </span>
  );
}

export function FieldLabel({
  label,
  required = false,
  optional = false,
  hint,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
      <span>
        {label}
        {required ? (
          <span className="ml-0.5 text-red-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      {hint ? <FieldHintButton hint={hint} /> : null}
      {optional ? (
        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          optional
        </span>
      ) : null}
    </span>
  );
}

export function TextField({
  label,
  type = "text",
  className = "",
  optional = false,
  hint,
  ...props
}: {
  label: string;
  optional?: boolean;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword ? (visible ? "text" : "password") : type;

  return (
    <label className="block space-y-1.5">
      <FieldLabel
        label={label}
        required={Boolean(props.required)}
        optional={optional}
        hint={hint}
      />
      <span className="relative block">
        <input
          {...props}
          type={inputType}
          className={`w-full rounded-lg border border-line bg-white px-3 py-2 text-base text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm ${
            isPassword ? "pr-10" : ""
          } ${className}`}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setVisible((v) => !v);
            }}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-ink"
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? (
              <EyeOff className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Eye className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
        ) : null}
      </span>
    </label>
  );
}
