"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@components/Popover";
import Separator from "@components/Separator";
import { DataTableColumnSettingsButton } from "@components/table/DataTableColumnSettingsButton";
import {
  DataTableColumnSettingsList,
  type DraftColumn,
} from "@components/table/DataTableColumnSettingsList";
import { cn } from "@utils/helpers";
import { RotateCcw } from "lucide-react";
import * as React from "react";
import { useRef, useState } from "react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  columns: DraftColumn[];
  defaultColumns: DraftColumn[];
  /** Applied right away: there's no confirm step. */
  onChange: (columns: DraftColumn[]) => void;
  onReset: () => void;
};

/**
 * A popover rather than a dropdown menu: a menu only lets the keyboard reach
 * its own items, which would leave the switches and move handles out of reach.
 */
export function DataTableColumnSettingsPopover({
  open,
  onOpenChange,
  columns,
  defaultColumns,
  onChange,
  onReset,
}: Readonly<Props>) {
  // While dragging, the pointer can leave the popover,
  // which would otherwise close it and drop the row being dragged.
  const dragging = useRef(false);
  // The list stays on screen while the popover fades out after Reset,
  // so Reset remounts it to drop a pending move rather than wait for the fade.
  const [resets, setResets] = useState(0);
  const isDefault = columns.every(
    (c, i) =>
      c.id === defaultColumns[i]?.id && c.visible === defaultColumns[i].visible,
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next || !dragging.current) onOpenChange(next);
      }}
    >
      <PopoverTrigger asChild>
        {/* Centred over the rows' "more" buttons, which sit in a `pr-4` cell
            and are 10px wider than this one. */}
        <DataTableColumnSettingsButton className={"mr-[21px]"} />
      </PopoverTrigger>
      <PopoverContent
        variant={"dark"}
        align={"end"}
        sideOffset={4}
        collisionPadding={16}
        // Switching a column on can push the button out of view;
        // the menu stays on screen so the other switches remain in reach.
        sticky={"always"}
        className={"w-64 p-1.5"}
      >
        <DataTableColumnSettingsList
          key={resets}
          columns={columns}
          onChange={onChange}
          onDraggingChange={(value) => (dragging.current = value)}
          className={"gap-0.5 max-h-[60vh] overflow-y-auto"}
        />
        <div className={"my-1.5"}>
          <Separator />
        </div>
        <button
          type={"button"}
          disabled={isDefault}
          onClick={() => {
            setResets((count) => count + 1);
            onReset();
            onOpenChange(false);
          }}
          className={cn(
            "flex w-full items-center gap-2.5 rounded-md py-2 pl-3 pr-2 text-sm outline-none transition-colors",
            "text-nb-gray-600 hover:bg-gray-100 hover:text-gray-900 focus-visible:bg-gray-100",
            "dark:text-nb-gray-300 dark:hover:bg-nb-gray-900 dark:hover:text-gray-50 dark:focus-visible:bg-nb-gray-900",
            "disabled:pointer-events-none disabled:opacity-50",
          )}
        >
          <RotateCcw size={14} className={"shrink-0"} />
          Reset
        </button>
      </PopoverContent>
    </Popover>
  );
}
