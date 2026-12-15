"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@components/DropdownMenu";
import { DataTableColumnSettingsButton } from "@components/table/DataTableColumnSettingsButton";
import {
  DataTableColumnSettingsList,
  type DraftColumn,
} from "@components/table/DataTableColumnSettingsList";
import { cn } from "@utils/helpers";
import { Check, RotateCcw, Rows3Icon } from "lucide-react";
import * as React from "react";
import { useRef, useState } from "react";

export type SettingsValue = { columns: DraftColumn[]; pageSize: number };

/** The height of a DropdownMenuItem, `py-1.5` around `text-sm`. */
const ITEM_HEIGHT = 32;

type DataTableColumnSettingsDropdownProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: SettingsValue;
  defaultValue: SettingsValue;
  /** Empty for a table without pages, which hides rows per page. */
  pageSizes: number[];
  /** Applied right away: a menu has no confirm step. */
  onChange: (value: SettingsValue) => void;
  onReset: () => void;
};

export function DataTableColumnSettingsDropdown({
  open,
  onOpenChange,
  value,
  defaultValue,
  pageSizes,
  onChange,
  onReset,
}: Readonly<DataTableColumnSettingsDropdownProps>) {
  const { columns, pageSize } = value;
  // While dragging, the pointer can leave the menu,
  // which would otherwise close it and drop the row being dragged.
  const dragging = useRef(false);
  const [rowsOpen, setRowsOpen] = useState(false);
  // Like a select, the current size opens level with the row.
  // Set on open only, so picking a size doesn't move the list under the pointer,
  // and kept after closing, so the list fades out where it was.
  const [rowsAlignOffset, setRowsAlignOffset] = useState(0);
  const isDefault =
    pageSize === defaultValue.pageSize &&
    columns.every((c, i) => c.id === defaultValue.columns[i]?.id && c.visible);

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (next || !dragging.current) onOpenChange(next);
      }}
      modal={false}
    >
      <DropdownMenuTrigger asChild>
        {/* Centred over the rows' "more" buttons, which sit in a `pr-4` cell
            and are 10px wider than this one. */}
        <DataTableColumnSettingsButton className={"mr-[21px]"} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={"end"}
        sideOffset={4}
        collisionPadding={16}
        className={"w-64 p-1.5"}
      >
        <DataTableColumnSettingsList
          columns={columns}
          onChange={(next) => onChange({ columns: next, pageSize })}
          onDraggingChange={(value) => (dragging.current = value)}
          className={"gap-0.5 max-h-[60vh] overflow-y-auto"}
        />

        {pageSizes.length > 0 && (
          <>
            <DropdownMenuSeparator className={"my-1.5"} />
            <DropdownMenuSub
              open={rowsOpen}
              onOpenChange={(next) => {
                if (next) {
                  const index = Math.max(0, pageSizes.indexOf(pageSize));
                  setRowsAlignOffset(-3 - index * ITEM_HEIGHT);
                }
                setRowsOpen(next);
              }}
            >
              <DropdownMenuSubTrigger className={"gap-2.5 py-2"}>
                <Rows3Icon size={14} className={"shrink-0"} />
                <span className={"grow"}>Rows per page</span>
                <span className={"text-sm text-nb-gray-400 tabular-nums"}>
                  {pageSize}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent
                  sideOffset={6}
                  alignOffset={rowsAlignOffset}
                  collisionPadding={16}
                  className={"w-40"}
                >
                  {pageSizes.map((size) => (
                    <DropdownMenuItem
                      key={size}
                      className={"gap-2.5"}
                      // `onClick`, not `onSelect`: DropdownMenuItem cancels the click,
                      // so Radix never selects, which also keeps the menu open.
                      onClick={() => onChange({ columns, pageSize: size })}
                    >
                      <Check
                        size={14}
                        className={cn(
                          "shrink-0",
                          size === pageSize ? "opacity-100" : "opacity-0",
                        )}
                      />
                      {size} rows
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          className={"gap-2.5 py-2"}
          disabled={isDefault}
          onClick={() => {
            onReset();
            onOpenChange(false);
          }}
        >
          <RotateCcw size={14} className={"shrink-0"} />
          Reset
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
