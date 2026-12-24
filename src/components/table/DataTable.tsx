"use client";
import { TableContentSkeleton } from "@components/skeletons/SkeletonTable";
import { DataTableColumnSettings } from "@components/table/DataTableColumnSettings";
import { DataTableInstanceProvider } from "@components/table/DataTableContext";
import DataTableGlobalSearch from "@components/table/DataTableGlobalSearch";
import { DataTableHeadingPortal } from "@components/table/DataTableHeadingPortal";
import {
  DataTablePagination,
  defaultPageSize,
  normalizePageSize,
} from "@components/table/DataTablePagination";
import DataTableResetFilterButton from "@components/table/DataTableResetFilterButton";
import { type EnabledColumnBreakpoint } from "@components/table/enabledColumnClass";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableWrapper,
} from "@components/table/Table";
import NoResults from "@components/ui/NoResults";
import { useEvenColumnWidths } from "@hooks/useEvenColumnWidths";
import { RankingInfo } from "@tanstack/match-sorter-utils";
import {
  Cell,
  ColumnDef,
  ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  PaginationState,
  Row,
  RowData,
  RowSelectionState,
  SortingFn,
  SortingState,
  Table as TanStackTable,
  useReactTable,
  VisibilityState,
} from "@tanstack/react-table";
import { FilterFn } from "@tanstack/table-core";
import { cn, removeAllSpaces } from "@utils/helpers";
import dayjs from "dayjs";
import { isEqual, trim } from "lodash";
import { usePathname } from "next/navigation";
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { useColumnLayout } from "@/hooks/useColumnLayout";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useTableSettings } from "@/hooks/useTableSettings";

declare module "@tanstack/table-core" {
  interface FilterFns {
    fuzzy: FilterFn<unknown>;
    dateRange: FilterFn<unknown>;
    exactMatch: FilterFn<unknown>;
    arrIncludesSomeExact: FilterFn<unknown>;
  }
  interface FilterMeta {
    itemRank: RankingInfo;
  }
  interface SortingFns {
    checkbox: SortingFn<unknown>;
    datetime: SortingFn<unknown>;
  }
  interface ColumnMeta<TData extends RowData, TValue> {
    /**
     * The column's name in the table settings.
     * Read from the header by default; set it when the header has no text
     * or needs its context to render.
     */
    label?: string;
    /** Classes applied to both the header and body cells of the column. */
    className?: string;
    /**
     * Hide the column on screens narrower than this breakpoint.
     * Unlike a `hidden` class in `className`, the table settings know about it:
     * the column shows as off there, and switching it on shows it at every width.
     */
    hiddenBelow?: EnabledColumnBreakpoint;
    /**
     * Keep the column at its content width.
     * Setting `fit` or `minWidth` on any column spreads the table's spare width
     * evenly over the other columns, see `useEvenColumnWidths`.
     */
    fit?: boolean;
    /** Share the table's spare width among the `fill` columns only, `fit` ones included. */
    fill?: boolean;
    /**
     * Let the column shrink and truncate when the table runs out of room,
     * down to its content width capped at this many pixels.
     * The cell must truncate its own content, e.g. `TextWithTooltip fluid`,
     * or text that does not fit spills into the next column.
     */
    minWidth?: number;
  }
}

const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  try {
    const val = row.getValue(columnId);
    if (!val) return false;
    if (typeof val !== "string") return false;
    // Strip spaces from BOTH the query and the value so multi-word searches
    // ("OpenAI API") match values that contain spaces ("openai api …").
    // Previously only the query was stripped, so any multi-word search failed.
    const needle = removeAllSpaces(trim(value.toLowerCase()));
    const haystack = removeAllSpaces(val.toLowerCase());
    return haystack.includes(needle);
  } catch (e) {
    return false;
  }
};

const exactMatch: FilterFn<any> = (row, columnId, value) => {
  return row.getValue(columnId) == value;
};

const isWithinRange: FilterFn<any> = (
  row,
  columnId,
  value: [start: Date, end: Date],
) => {
  const date = dayjs(row.getValue(columnId));
  const [start, end] = value;
  if ((start || end) && !date) return false;
  if (start && !end) {
    return date.isAfter(dayjs(start));
  } else if (!start && end) {
    return date.isBefore(dayjs(end));
  } else if (start && end) {
    return date.isAfter(dayjs(start)) && date.isBefore(dayjs(end));
  } else return true;
};

const arrIncludesSomeExact: FilterFn<any> = (
  row,
  columnId,
  value: string[],
) => {
  const rowValue = row.getValue(columnId);
  if (!rowValue && rowValue !== 0) return false;
  return value.some((val) => val === rowValue);
};

const datetimeSort: SortingFn<any> = (rowA, rowB, columnId) => {
  const aConnected = rowA.original?.connected;
  const bConnected = rowB.original?.connected;
  if (aConnected !== bConnected) return aConnected ? 1 : -1;
  const a = dayjs(rowA.getValue(columnId)).valueOf();
  const b = dayjs(rowB.getValue(columnId)).valueOf();
  return a - b;
};

const checkboxSort: SortingFn<any> = (rowA, rowB, columnId) => {
  const valueA =
    columnId === "select" ? rowA.getIsSelected() : rowA.getValue(columnId);
  const valueB =
    columnId === "select" ? rowB.getIsSelected() : rowB.getValue(columnId);
  if (valueA && !valueB) {
    return -1;
  }
  if (!valueA && valueB) {
    return 1;
  }
  return 0;
};

/**
 * Rows are not required to carry an `id`, and some carry a nullable one, so
 * read it defensively rather than asserting it exists. Rows without a usable id
 * fall back to `fallbackRowId` — previously they silently got `undefined` as the
 * row key under `useRowId`, which breaks row selection.
 */
function readRowId(row: unknown): string | undefined {
  if (typeof row !== "object" || row === null || !("id" in row)) return;
  const id = (row as { id?: unknown }).id;
  return typeof id === "string" ? id : undefined;
}

/** Namespaced so an id-less row cannot collide with a real id like "1". */
const fallbackRowId = (index: number) => `row-${index}`;

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[] | undefined;
  children?: (table: TanStackTable<TData>) => React.ReactNode;
  aboveTable?: (table: TanStackTable<TData>) => React.ReactNode;
  searchPlaceholder?: string;
  columnVisibility?: VisibilityState;
  setColumnVisibility?: React.Dispatch<React.SetStateAction<VisibilityState>>;
  sorting?: SortingState;
  setSorting?: React.Dispatch<React.SetStateAction<SortingState>>;
  text?: string;
  onRowClick?: (row: Row<TData>, cell: string) => void;
  getStartedCard?: React.ReactNode;
  placeholders?: TData[];
  renderExpandedRow?: (row: TData) => React.ReactNode;
  renderRow?: (row: TData, children: React.ReactNode) => React.ReactNode;
  minimal?: boolean;
  className?: string;
  inset?: boolean;
  isLoading?: boolean;
  isFetching?: boolean;
  as?: "div" | "table";
  paginationClassName?: string;
  rowClassName?: string | ((row: Row<TData>) => string);
  cellClassName?: (cell: Cell<TData, unknown>) => string;
  wrapperClassName?: string;
  tableClassName?: string;
  searchClassName?: string;
  showSearchAndFilters?: boolean;
  rightSide?: (table: TanStackTable<TData>) => React.ReactNode;
  manualPagination?: boolean;
  manualFiltering?: boolean;
  manualColumnFiltering?: boolean;
  showHeader?: boolean;
  rowSelection?: RowSelectionState;
  setRowSelection?: React.Dispatch<React.SetStateAction<RowSelectionState>>;
  enableRowSelection?: boolean | ((row: Row<TData>) => boolean);
  useRowId?: boolean;
  headingTarget?: HTMLHeadingElement | null;
  showResetFilterButton?: boolean;
  serverSidePagination?: boolean;
  hasServerSideFilters?: boolean;
  onFilterReset?: () => void;
  wrapperComponent?: React.ElementType;
  wrapperProps?: any;
  keepStateInLocalStorage?: boolean;
  paginationPaddingClassName?: string;
  tableCellClassName?: string;
  tableHeadClassName?: string;
  initialSelectionState?: RowSelectionState;
  initialPageSize?: number;
  uniqueKey?: string;
  resetRowSelectionOnSearch?: boolean;
  resetRowSelectionOnFilter?: boolean;
  pageCount?: number;
  pagination?: { pageIndex: number; pageSize: number };
  onPaginationChange?: (pagination: {
    pageIndex: number;
    pageSize: number;
  }) => void;
  totalRecords?: number;
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
  columnFilters?: ColumnFiltersState;
  onColumnFiltersChange?: (filters: ColumnFiltersState) => void;
  initialFilters?: ColumnFiltersState;
  initialSearch?: string;
  onSearchClick?: () => void;
  /**
   * The table's own id, unique across the dashboard, e.g. `"peers"`.
   * Its column and rows-per-page choices are saved under it in
   * `netbird-table-settings`; without one they last until reload.
   * Not set on the DOM: a table shown in every expanded row repeats its id.
   */
  id?: string;
  /**
   * Shows a button at the right end of the header row to show, hide and
   * reorder columns and set the rows per page.
   */
  showColumnSettings?: boolean;
}

export const stopRowClick = (event: React.SyntheticEvent) =>
  event.stopPropagation();

export function DataTable<TData, TValue>({
  columns,
  data,
  children,
  searchPlaceholder = "Search...",
  columnVisibility = {},
  setColumnVisibility,
  sorting = [],
  setSorting,
  text = "rows",
  onRowClick,
  getStartedCard,
  renderExpandedRow,
  renderRow,
  minimal,
  className,
  tableClassName,
  inset,
  isLoading = false,
  isFetching = false,
  paginationClassName,
  rowClassName,
  cellClassName,
  wrapperClassName,
  as = "table",
  aboveTable,
  searchClassName,
  rightSide,
  manualPagination = false,
  manualFiltering = false,
  manualColumnFiltering = false,
  showHeader = true,
  rowSelection,
  setRowSelection,
  enableRowSelection,
  useRowId,
  headingTarget,
  showResetFilterButton = true,
  serverSidePagination = false,
  hasServerSideFilters,
  onFilterReset,
  showSearchAndFilters = true,
  wrapperProps,
  wrapperComponent,
  keepStateInLocalStorage = true,
  paginationPaddingClassName,
  tableCellClassName,
  tableHeadClassName,
  initialPageSize = defaultPageSize,
  uniqueKey,
  resetRowSelectionOnSearch = true,
  resetRowSelectionOnFilter = false,
  pageCount,
  pagination,
  onPaginationChange,
  totalRecords,
  globalFilter,
  onGlobalFilterChange,
  columnFilters: externalColumnFilters,
  onColumnFiltersChange: externalOnColumnFiltersChange,
  initialFilters,
  initialSearch,
  onSearchClick,
  id,
  showColumnSettings = false,
}: Readonly<DataTableProps<TData, TValue>>) {
  const path = usePathname();
  const isInitialRender = useRef(true);
  const [tableElement, setTableElement] = useState<HTMLTableElement | null>(
    null,
  );

  const [showOverlay, setShowOverlay] = useState(false);
  const overlayTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!serverSidePagination) return;
    if (isFetching && !isLoading) {
      overlayTimer.current = setTimeout(() => setShowOverlay(true), 500);
    } else {
      clearTimeout(overlayTimer.current);
      setShowOverlay(false);
    }
    return () => clearTimeout(overlayTimer.current);
  }, [serverSidePagination, isFetching, isLoading]);

  const [localColumnFilters, setLocalColumnFilters] =
    useLocalStorage<ColumnFiltersState>(
      `netbird-table-columns${uniqueKey ? "/" + (uniqueKey as string) : path}`,
      [],
      keepStateInLocalStorage && !manualColumnFiltering,
      initialFilters,
    );
  const [localGlobalSearch, setLocalGlobalSearch] = useLocalStorage(
    `netbird-table-search${uniqueKey ? "/" + (uniqueKey as string) : path}`,
    globalFilter || "",
    keepStateInLocalStorage && !manualFiltering,
    initialSearch,
  );

  const [paginationState, setPaginationState] =
    useLocalStorage<PaginationState>(
      `netbird-table-pagination${
        uniqueKey ? "/" + (uniqueKey as string) : path
      }`,
      {
        pageIndex: pagination?.pageIndex ?? 0,
        pageSize: pagination?.pageSize ?? initialPageSize,
      },
      keepStateInLocalStorage && !manualPagination,
    );

  const [tableSettings, updateTableSettings] = useTableSettings(id);
  const columnLayout = useColumnLayout(
    columns,
    columnVisibility,
    showColumnSettings,
    tableSettings,
    updateTableSettings,
  );

  // A saved page size wins over the one kept with the page index.
  const localPageSize = normalizePageSize(
    tableSettings.pageSize ?? paginationState.pageSize,
    initialPageSize,
  );
  const localPagination: PaginationState = {
    // The page index was kept with another page size, e.g. one no longer
    // offered or one changed in another tab, and could point past the rows.
    pageIndex:
      localPageSize === paginationState.pageSize
        ? paginationState.pageIndex
        : 0,
    pageSize: localPageSize,
  };

  const hasInitialData = !!(data && data.length > 0);

  // The pagination prop is undefined while server data is loading,
  // so fall back to the first page instead of handing updaters undefined.
  const manualPaginationState: PaginationState = {
    pageIndex: pagination?.pageIndex ?? 0,
    pageSize: pagination?.pageSize ?? initialPageSize,
  };

  const table = useReactTable({
    data: hasInitialData ? data : [],
    columns,
    filterFns: {
      fuzzy: fuzzyFilter,
      dateRange: isWithinRange,
      exactMatch,
      arrIncludesSomeExact,
    },
    autoResetPageIndex: false,
    autoResetAll: false,
    autoResetExpanded: false,
    manualPagination: manualPagination,
    manualSorting: serverSidePagination,
    manualFiltering: manualFiltering || manualColumnFiltering,
    pageCount: pageCount,
    state: {
      sorting,
      rowSelection: rowSelection ?? {},
      columnFilters: manualColumnFiltering
        ? externalColumnFilters || []
        : localColumnFilters,
      columnVisibility: columnLayout.columnVisibility,
      columnOrder: columnLayout.columnOrder,
      globalFilter: manualFiltering ? globalFilter : localGlobalSearch,
      pagination: manualPagination ? manualPaginationState : localPagination,
    },
    initialState: {
      pagination: {
        pageIndex: pagination?.pageIndex ?? 0,
        pageSize: pagination?.pageSize ?? initialPageSize,
      },
      columnFilters: initialFilters,
      globalFilter: initialSearch,
    },
    sortingFns: {
      checkbox: checkboxSort,
      datetime: datetimeSort,
    },
    getRowId: useRowId
      ? (row, index) => readRowId(row) ?? fallbackRowId(index)
      : undefined,
    enableRowSelection,
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onPaginationChange: (updater) => {
      if (manualPagination) {
        if (isInitialRender.current) {
          isInitialRender.current = false;
          return;
        }
        if (typeof updater === "function") {
          const newState = updater(manualPaginationState);
          onPaginationChange?.(newState);
        } else {
          onPaginationChange?.(updater);
        }
      } else {
        const next =
          typeof updater === "function" ? updater(localPagination) : updater;
        if (id && next.pageSize !== localPagination.pageSize) {
          updateTableSettings({ pageSize: next.pageSize });
        }
        setPaginationState(next);
      }
    },
    onColumnFiltersChange: (filters) => {
      if (manualColumnFiltering) {
        externalOnColumnFiltersChange?.(filters as ColumnFiltersState);
      } else {
        setLocalColumnFilters(filters as ColumnFiltersState);
      }
      // Rows hidden by a filter stay in the selection map, so tables whose bulk
      // actions are destructive opt into clearing it whenever filters change.
      if (resetRowSelectionOnFilter) setRowSelection?.({});
    },
    onGlobalFilterChange: (value) => {
      if (manualFiltering) {
        onGlobalFilterChange?.(value);
      } else {
        setLocalGlobalSearch(value);
      }
    },
    globalFilterFn: fuzzyFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const [accordion, setAccordion] = useState<string[]>();

  const TableComponent = as === "table" ? Table : "div";
  const TableHeaderComponent = as === "table" ? TableHeader : "div";
  const TableBodyComponent = as === "table" ? TableBody : "div";
  const TableRowComponent = as === "table" ? TableRow : "div";
  const TableCellComponent = as === "table" ? TableCell : "div";
  const TableDataUnstyledComponent = as === "table" ? "td" : "div";
  const TableRowUnstyledComponent = as === "table" ? "tr" : "div";

  /**
   * Reset all filters, search & set pagination to first page
   */
  const resetFilters = () => {
    table.setPageIndex(0);
    if (manualColumnFiltering) {
      externalOnColumnFiltersChange?.([]);
    } else {
      setLocalColumnFilters([]);
    }
    if (manualFiltering) {
      onGlobalFilterChange?.("");
    } else {
      setLocalGlobalSearch("");
    }
    setRowSelection?.({});
    onFilterReset?.();
    setSearchKey((prev) => (prev === 0 ? 1 : 0));
  };

  const [searchKey, setSearchKey] = useState(0);

  useEffect(() => {
    if (manualPagination && pagination) {
      const currentPagination = table.getState().pagination;
      if (isEqual(currentPagination, pagination)) return;

      table.setPagination({
        pageIndex: pagination.pageIndex,
        pageSize: pagination.pageSize,
      });
    }
  }, [manualPagination, pagination, table]);

  useEffect(() => {
    if (manualFiltering && globalFilter !== undefined) {
      const currentGlobalFilter = table.getState().globalFilter;
      if (currentGlobalFilter !== globalFilter) {
        table.setGlobalFilter(globalFilter);
      }
    }
  }, [manualFiltering, globalFilter, table]);

  useEffect(() => {
    if (manualColumnFiltering && externalColumnFilters) {
      const currentFilters = table.getState().columnFilters;
      if (!isEqual(currentFilters, externalColumnFilters)) {
        table.setColumnFilters(externalColumnFilters);
      }
    }
  }, [manualColumnFiltering, externalColumnFilters, table]);

  useEvenColumnWidths(
    tableElement,
    table
      .getVisibleLeafColumns()
      .some(
        ({ columnDef: { meta } }) => meta?.fit || meta?.fill || meta?.minWidth,
      ),
    Object.keys(columnLayout.screenClassNames).join(),
  );

  // A table with manual pagination but no handler shows all its rows.
  const pagesManually = manualPagination && !!onPaginationChange;

  // Back to the table's defaults, with nothing left saved for it.
  const resetSettings = () => {
    updateTableSettings({
      order: undefined,
      hidden: undefined,
      shown: undefined,
      pageSize: undefined,
    });
    if (!manualPagination) {
      setPaginationState({ pageIndex: 0, pageSize: initialPageSize });
    } else if (pagesManually) {
      onPaginationChange?.({ pageIndex: 0, pageSize: initialPageSize });
    }
  };

  // The server holds a manually paged table's pages,
  // so its saved page size is handed over once, on load.
  const savedPageSize = useRef(tableSettings.pageSize);
  useEffect(() => {
    const saved =
      savedPageSize.current &&
      normalizePageSize(savedPageSize.current, initialPageSize);
    savedPageSize.current = undefined;
    if (!pagesManually || !saved) return;
    if (saved !== (pagination?.pageSize ?? initialPageSize)) {
      onPaginationChange?.({ pageIndex: 0, pageSize: saved });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const content = (
    <div className={cn("relative table-fixed-scroll", className)}>
      {showSearchAndFilters && (
        <div className={cn("flex gap-x-4 gap-y-6", !minimal && "p-default")}>
          <DataTableGlobalSearch
            className={searchClassName}
            disabled={false} // Never disable the search input
            key={searchKey}
            onClick={onSearchClick}
            isLoading={isLoading}
            globalSearch={
              manualFiltering ? globalFilter || "" : localGlobalSearch
            }
            setGlobalSearch={(val) => {
              table.setPageIndex(0);
              if (manualFiltering) {
                onGlobalFilterChange?.(val);
              } else {
                setLocalGlobalSearch(val);
              }
              resetRowSelectionOnSearch && setRowSelection?.({});
            }}
            placeholder={searchPlaceholder}
          />
          {children?.(table)}
          {showResetFilterButton && (
            <DataTableResetFilterButton
              onClick={resetFilters}
              table={table}
              hasServerSideFilters={hasServerSideFilters}
            />
          )}
          <div className={"flex gap-4 grow"}>
            <div className={"flex gap-4"}></div>
            {rightSide?.(table)}
          </div>
        </div>
      )}

      {aboveTable?.(table)}

      <div className="relative">
        {showOverlay && (
          <div className="absolute inset-0 bg-nb-gray-950/60 z-10 rounded-md animate-pulse" />
        )}
        <TableWrapper
          wrapperComponent={wrapperComponent}
          wrapperProps={wrapperProps}
        >
          {isLoading ? (
            <TableContentSkeleton />
          ) : !hasInitialData && !hasServerSideFilters ? (
            getStartedCard
          ) : (
            <TableComponent
              ref={setTableElement}
              className={cn("relative mt-6", tableClassName)}
              minimal={minimal}
            >
              {showHeader && as == "table" && (
                <TableHeaderComponent minimal={minimal}>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRowComponent key={headerGroup.id} minimal={minimal}>
                      {headerGroup.headers.map((header, index, headers) => {
                        const content = header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            );
                        const withSettings =
                          showColumnSettings && index === headers.length - 1;
                        return (
                          <TableHead
                            // The settings cell keeps one key, so reordering
                            // columns from its popover doesn't remount it mid-drag.
                            key={withSettings ? "column-settings" : header.id}
                            minimal={minimal}
                            inset={inset}
                            className={cn(
                              tableHeadClassName,
                              header.column.columnDef.meta?.className,
                              columnLayout.screenClassNames[header.column.id],
                            )}
                            data-fit={
                              header.column.columnDef.meta?.fit || undefined
                            }
                            data-fill={
                              header.column.columnDef.meta?.fill || undefined
                            }
                            data-min-width={
                              header.column.columnDef.meta?.minWidth
                            }
                          >
                            {withSettings ? (
                              <div className={"flex items-center gap-2"}>
                                <div className={"grow min-w-0"}>{content}</div>
                                <DataTableColumnSettings
                                  state={columnLayout}
                                  onReset={resetSettings}
                                />
                              </div>
                            ) : (
                              content
                            )}
                          </TableHead>
                        );
                      })}
                    </TableRowComponent>
                  ))}
                </TableHeaderComponent>
              )}

              <TableBodyComponent
                className={cn(
                  "relative",
                  data == undefined && "blur-sm",
                  wrapperClassName,
                )}
              >
                {table.getRowModel().rows?.length ? (
                  table.getRowModel().rows.map((row) => {
                    const expandedRow = renderExpandedRow?.(row.original);
                    const rowId = readRowId(row.original) ?? row.id;
                    const isExpanded = accordion?.includes(rowId);
                    const rowContent = (
                      <React.Fragment key={row.id}>
                        <TableRowComponent
                          minimal={minimal}
                          data-row-id={rowId}
                          className={cn(
                            (onRowClick || renderExpandedRow) &&
                              "relative group/accordion",
                            (onRowClick || expandedRow) && "cursor-pointer",
                            typeof rowClassName === "function"
                              ? rowClassName(row)
                              : rowClassName,
                          )}
                          data-state={row.getIsSelected() && "selected"}
                          data-accordion={isExpanded ? "opened" : "closed"}
                          onClick={(e) => {
                            if (expandedRow) {
                              e.preventDefault();
                              e.stopPropagation();
                              setAccordion((prev) => {
                                if (prev?.includes(rowId)) {
                                  return prev.filter((item) => item !== rowId);
                                } else {
                                  return [...(prev ?? []), rowId];
                                }
                              });
                            }
                          }}
                        >
                          {row.getVisibleCells().map((cell) => (
                            <TableCellComponent
                              key={cell.id}
                              className={cn(
                                "relative",
                                tableCellClassName,
                                cell.column.columnDef.meta?.className,
                                columnLayout.screenClassNames[cell.column.id],
                                cellClassName?.(cell),
                              )}
                              minimal={minimal}
                              inset={inset}
                              onClick={() => {
                                onRowClick && onRowClick(row, cell.column.id);
                              }}
                            >
                              <div
                                className={
                                  "absolute left-0 top-0 w-full h-full z-0"
                                }
                              ></div>
                              <div
                                className={cn(
                                  "relative z-[1]",
                                  // Reports a min-content width of 0, so the
                                  // column can shrink below its text width.
                                  cell.column.columnDef.meta?.minWidth &&
                                    "grid grid-cols-[minmax(0,max-content)]",
                                )}
                              >
                                {flexRender(
                                  cell.column.columnDef.cell,
                                  cell.getContext(),
                                )}
                              </div>
                            </TableCellComponent>
                          ))}
                        </TableRowComponent>

                        {expandedRow && isExpanded && (
                          <TableRowComponent
                            data-row-id={row.id + "-expanded-row"}
                            minimal={minimal}
                            className={cn(
                              onRowClick && "cursor-pointer relative",
                              typeof rowClassName === "function"
                                ? rowClassName(row)
                                : rowClassName,
                            )}
                            data-state={row.getIsSelected() && "selected"}
                          >
                            <TableDataUnstyledComponent
                              className={"w-full"}
                              colSpan={row.getVisibleCells().length}
                            >
                              {expandedRow}
                            </TableDataUnstyledComponent>
                          </TableRowComponent>
                        )}
                      </React.Fragment>
                    );

                    return renderRow
                      ? renderRow(row.original, rowContent)
                      : rowContent;
                  })
                ) : (
                  <TableRowUnstyledComponent>
                    <TableCellComponent
                      colSpan={columns.length}
                      className="!py-0 !px-0 text-center"
                    >
                      <NoResults className={"py-4"} />
                    </TableCellComponent>
                  </TableRowUnstyledComponent>
                )}
              </TableBodyComponent>
            </TableComponent>
          )}
        </TableWrapper>
      </div>

      <div className={paginationClassName}>
        <DataTablePagination
          table={table}
          text={text}
          paginationPadding={paginationPaddingClassName}
          totalRecords={totalRecords}
        />
      </div>

      <DataTableHeadingPortal
        table={table}
        headingTarget={headingTarget}
        totalRecords={totalRecords}
        manualPagination={manualPagination}
        hasActiveFilters={hasServerSideFilters}
      />
    </div>
  );

  return (
    <DataTableInstanceProvider table={table}>
      {content}
    </DataTableInstanceProvider>
  );
}
