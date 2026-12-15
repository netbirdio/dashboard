"use client";

import {
  DataTableColumnSettingsDropdown,
  type SettingsValue,
} from "@components/table/DataTableColumnSettingsDropdown";
import { type DraftColumn } from "@components/table/DataTableColumnSettingsList";
import { pageSizeOptions } from "@components/table/DataTablePagination";
import type { Table } from "@tanstack/react-table";
import { useState } from "react";
import {
  type ColumnLayoutState,
  orderConfigurable,
} from "@/hooks/useColumnLayout";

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
  onPageSizeChange,
  onReset,
}: Readonly<Props<TData>>) {
  const { labels, configurableIds, layout, setLayout } = state;
  const [open, setOpen] = useState(false);

  if (configurableIds.length === 0) return null;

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

  const apply = (next: SettingsValue) => {
    setLayout({
      order: next.columns.map((c) => c.id),
      hidden: next.columns.filter((c) => !c.visible).map((c) => c.id),
    });
    if (onPageSizeChange && next.pageSize !== value.pageSize) {
      onPageSizeChange(next.pageSize);
    }
  };

  return (
    <DataTableColumnSettingsDropdown
      open={open}
      onOpenChange={setOpen}
      value={value}
      defaultValue={{
        columns: toDraft(configurableIds, false),
        pageSize: onPageSizeChange
          ? table.initialState.pagination.pageSize
          : value.pageSize,
      }}
      pageSizes={onPageSizeChange ? pageSizeOptions : []}
      onChange={apply}
      onReset={onReset}
    />
  );
}
