"use client";

import {
  moduleFields,
  moduleIdsOnly,
  selectedFieldIds,
  withFieldSelection,
  type ModuleField,
} from "@/lib/custom-users";
import {
  SALES_EXTRA_MODULES,
  sanitizeSalesExtraModules,
} from "@/lib/sales-extra-modules";

function Switch({
  on,
  label,
  onClick,
}: {
  on: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        on ? "bg-brand" : "bg-slate-300"
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
          on ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

function fieldsFor(moduleId: string): ModuleField[] {
  return moduleFields("stl", moduleId);
}

function fieldChecked(modules: string[], moduleId: string, fieldId: string) {
  const selected = selectedFieldIds(modules, moduleId);
  if (selected === null) return true;
  if (moduleId === "approvals" && selected.includes("approve")) return true;
  return selected.includes(fieldId);
}

export function SalesExtraModulesEditor({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const modules = sanitizeSalesExtraModules(value);

  function toggleModule(moduleId: string) {
    const on = moduleIdsOnly(modules).includes(moduleId);
    const next = on
      ? modules.filter((id) => id !== moduleId && !id.startsWith(`${moduleId}:`))
      : [...modules, moduleId];
    onChange(sanitizeSalesExtraModules(next));
  }

  function toggleField(moduleId: string, fieldId: string) {
    const known = fieldsFor(moduleId).map((field) => field.id);
    const selected = selectedFieldIds(modules, moduleId);
    const currentIds =
      selected === null || (moduleId === "approvals" && selected.includes("approve"))
        ? known
        : selected;
    const nextIds = currentIds.includes(fieldId)
      ? currentIds.filter((id) => id !== fieldId)
      : [...currentIds, fieldId];
    const stored = nextIds.length === known.length ? null : nextIds;
    onChange(
      sanitizeSalesExtraModules(
        withFieldSelection(modules, moduleId, stored, known),
      ),
    );
  }

  return (
    <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-white px-3">
      {SALES_EXTRA_MODULES.map((item) => {
        const on = moduleIdsOnly(modules).includes(item.id);
        const fields = fieldsFor(item.id);
        let lastGroup = "";
        return (
          <li key={item.id} className="py-2.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-ink">{item.label}</span>
              <Switch
                on={on}
                label={item.label}
                onClick={() => toggleModule(item.id)}
              />
            </div>
            {on && fields.length > 0 ? (
              <ul className="mt-2 space-y-1 rounded-lg bg-[#f7f5f0] px-3 py-2">
                {fields.map((field) => {
                  const checked = fieldChecked(modules, item.id, field.id);
                  const showGroup = Boolean(field.group) && field.group !== lastGroup;
                  if (field.group) lastGroup = field.group;
                  return (
                    <li key={field.id}>
                      {showGroup ? (
                        <p className="px-1 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase first:pt-0">
                          {field.group}
                        </p>
                      ) : null}
                      <div className="flex items-center justify-between gap-3 px-1 py-1">
                        <span className="text-sm text-ink">{field.label}</span>
                        <Switch
                          on={checked}
                          label={field.label}
                          onClick={() => toggleField(item.id, field.id)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
