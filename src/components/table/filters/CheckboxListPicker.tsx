"use client";

import { Checkbox } from "@components/Checkbox";
import { ScrollArea, ScrollAreaViewport } from "@components/ScrollArea";
import { cn } from "@utils/helpers";
import * as React from "react";

// CheckboxListPicker — multi-select with checkboxes. Designed for small
// finite option sets (no search). For long, dynamic lists with search,
// use GroupsPicker or UsersPicker as the model.
export type CheckboxOption<V> = {
  value: V;
  label: string;
};

type Props<V extends string | number> = {
  value: V[] | undefined;
  onChange: (next: V[] | undefined) => void;
  close: () => void;
  options: CheckboxOption<V>[];
};

export function CheckboxListPicker<V extends string | number>({
  value,
  onChange,
  options,
}: Props<V>) {
  const selected = value ?? [];

  const toggle = (v: V) => {
    const isSelected = selected.includes(v);
    const next = isSelected
      ? selected.filter((s) => s !== v)
      : [...selected, v];
    onChange(next.length ? next : undefined);
  };

  return (
    <ScrollArea scrollbars={"vertical"} withoutViewport>
      {/* The height limit sits on the viewport, the element that scrolls.
          Radix wraps the content in a `display: table` div,
          which would grow with a long label instead of truncating it. */}
      <ScrollAreaViewport className={"max-h-[260px] [&>div]:!block"}>
        <div className={"flex flex-col gap-0.5"}>
          {options.map((option) => {
            const isSelected = selected.includes(option.value);
            return (
              <div
                key={String(option.value)}
                role={"button"}
                tabIndex={0}
                className={cn(
                  "flex items-center gap-2.5 px-2 py-1.5 rounded text-sm transition-colors cursor-pointer",
                  "text-nb-gray-300 hover:bg-nb-gray-900 hover:text-nb-gray-100 dark:hover:text-white",
                  isSelected && "text-nb-gray-100 dark:text-white",
                )}
                onClick={() => toggle(option.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggle(option.value);
                  }
                }}
              >
                <span className={"shrink-0"}>
                  <Checkbox checked={isSelected} tabIndex={-1} />
                </span>
                <span className={"truncate min-w-0"} title={option.label}>
                  {option.label}
                </span>
              </div>
            );
          })}
        </div>
      </ScrollAreaViewport>
    </ScrollArea>
  );
}

// Helper to produce a chip body for multi-select filters with bounded
// option sets. Returns:
//   null  when no selections
//   the option's label when exactly one is selected
//   `N {plural}` when multiple are selected (e.g. "3 OSes")
export function formatCheckboxChip<V>(
  value: V[] | undefined,
  options: CheckboxOption<V>[],
  plural: string,
): string | null {
  if (!value || value.length === 0) return null;
  if (value.length === 1) {
    return options.find((o) => o.value === value[0])?.label ?? String(value[0]);
  }
  return `${value.length} ${plural}`;
}
