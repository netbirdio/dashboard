"use client";

import {
  DataTableColumnSettingsDropdown,
  type SettingsValue,
} from "@components/table/DataTableColumnSettingsDropdown";
import { type DraftColumn } from "@components/table/DataTableColumnSettingsList";
import { pageSizeOptions } from "@components/table/DataTablePagination";
import type { Table } from "@tanstack/react-table";
import { useOptimistic, useState, useTransition } from "react";
import {
  type ColumnLayoutState,
  orderConfigurable,
} from "@/hooks/useColumnLayout";

const SHOW_ROWS_PER_PAGE = false;

type Props<TData> = {
  table: Table<TData>;
  state: ColumnLayoutState;
  /** Leave out for a table that shows all its rows: the menu then has no rows per page. */
  onPageSizeChange?: (pageSize: number) => void;
  onReset: () => void;
};

/**
 * The button at the right end of a table's header row that opens the
 * columns to show, hide and reorder, and the rows per page.
 */
export function DataTableColumnSettings<TData>({
  table,
  state,
  onPageSizeChange: setPageSize,
  onReset,
}: Readonly<Props<TData>>) {
  // Rows per page joins this menu in a later change; until then it's hidden.
  const onPageSizeChange = SHOW_ROWS_PER_PAGE ? setPageSize : undefined;
  const { labels, configurableIds, layout, setLayout } = state;
  const [open, setOpen] = useState(false);
  const hidden = new Set(layout.hidden);
  const toDraft = (ids: string[], useHidden: boolean): DraftColumn[] =>
    ids.map((id) => ({
      id,
      label: labels[id],
      visible: !useHidden || !hidden.has(id),
    }));

  const value: SettingsValue = {
    columns: toDraft(orderConfigurable(configurableIds, layout.order), true),
    pageSize: table.getState().pagination.pageSize,
  };
  const defaultValue: SettingsValue = {
    columns: toDraft(configurableIds, false),
    pageSize: onPageSizeChange
      ? table.initialState.pagination.pageSize
      : value.pageSize,
  };

  // Re-rendering a long table takes a moment, so the menu shows a change
  // straight away and the table follows in a transition,
  // which keeps switches and drags responsive while the rows render.
  const [, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(value);

  if (configurableIds.length === 0) return null;

  const apply = (next: SettingsValue) =>
    startTransition(() => {
      setShown(next);
      setLayout({
        order: next.columns.map((c) => c.id),
        hidden: next.columns.filter((c) => !c.visible).map((c) => c.id),
      });
      if (onPageSizeChange && next.pageSize !== value.pageSize) {
        onPageSizeChange(next.pageSize);
      }
    });

  const reset = () =>
    startTransition(() => {
      setShown(defaultValue);
      onReset();
    });

  return (
    <DataTableColumnSettingsDropdown
      open={open}
      onOpenChange={setOpen}
      value={shown}
      defaultValue={defaultValue}
      pageSizes={onPageSizeChange ? pageSizeOptions : []}
      onChange={apply}
      onReset={reset}
    />
  );
}
