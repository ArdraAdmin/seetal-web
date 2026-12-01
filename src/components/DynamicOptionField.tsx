"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { FieldLabel } from "@/components/ui";

export function DynamicOptionField({
  label,
  value,
  options,
  onChange,
  onCreate,
  required = false,
  optional = false,
  disabled = false,
  placeholder = "Search or add",
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  onCreate: (value: string) => Promise<string>;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return options;
    return options.filter((option) => option.toLowerCase().includes(term));
  }, [options, query]);

  const typed = query.replace(/\s+/g, " ").trim();
  const exact = options.some((option) => option.toLowerCase() === typed.toLowerCase());
  const canAdd = typed.length > 0 && !exact;
  const rows = canAdd ? [...filtered, `__add__:${typed}`] : filtered;
  const highlighted = rows.length === 0 ? 0 : Math.min(activeIndex, rows.length - 1);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    setQuery("");
  }

  async function add(next: string) {
    setSaving(true);
    setError(null);
    try {
      const saved = await onCreate(next);
      onChange(saved);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add this value");
    } finally {
      setSaving(false);
    }
  }

  function choose(next: string) {
    if (next.startsWith("__add__:")) {
      void add(next.slice("__add__:".length));
      return;
    }
    onChange(next);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(index + 1, Math.max(rows.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
      return;
    }
    if (event.key === "Enter" && open) {
      event.preventDefault();
      const next = rows[highlighted];
      if (next) choose(next);
    }
  }

  return (
    <div ref={rootRef} className="relative block space-y-1.5">
      <FieldLabel label={label} required={required} optional={optional} />
      <div className="relative">
        <input
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          disabled={disabled || saving}
          value={open ? query : value}
          placeholder={value || placeholder}
          onClick={() => {
            setOpen(true);
            setActiveIndex(0);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActiveIndex(0);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setActiveIndex(0);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          className="w-full rounded-lg border border-line bg-white px-3 py-2 pr-9 text-base text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
        />
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-line bg-white py-1 shadow-lg"
        >
          {rows.length === 0 ? (
            <li className="px-3 py-2 text-sm text-slate-500">Type a value to add it</li>
          ) : (
            rows.map((row, index) => {
              const adding = row.startsWith("__add__:");
              const text = adding ? row.slice("__add__:".length) : row;
              return (
                <li key={row}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === highlighted}
                    className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${
                      index === highlighted ? "bg-[#f7f5f0]" : "bg-white"
                    }`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => choose(row)}
                  >
                    {adding ? <Plus className="h-3.5 w-3.5 text-slate-500" /> : null}
                    <span>{adding ? `Add “${text}”` : text}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
    </div>
  );
}
