"use client";

import { FieldLabel } from "@/components/ui";
import {
  STORE_COMPANY_OPTIONS,
  type StoreCompanyKey,
} from "@/lib/store-companies";

export function StoreCompanyPicker({
  value,
  onChange,
}: {
  value: StoreCompanyKey[];
  onChange: (next: StoreCompanyKey[]) => void;
}) {
  const selected = new Set(value);

  function toggle(key: StoreCompanyKey) {
    const next = selected.has(key)
      ? value.filter((item) => item !== key)
      : [...value, key];
    onChange(next);
  }

  return (
    <div className="space-y-2 sm:col-span-2">
      <FieldLabel label="Visible to companies" required />
      <p className="text-xs text-slate-500">
        The store appears for every company you select, on that company&apos;s
        store list and for salespeople working in that company.
      </p>
      <div className="flex flex-wrap gap-2">
        {STORE_COMPANY_OPTIONS.map((option) => {
          const checked = selected.has(option.key);
          return (
            <label
              key={option.key}
              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                checked
                  ? "border-brand bg-brand/10 text-ink"
                  : "border-line text-slate-700"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(option.key)}
                className="rounded border-line"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </div>
  );
}
