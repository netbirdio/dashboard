import { ColumnDef, Table } from "@tanstack/react-table";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizePageSize } from "./DataTablePagination";

vi.mock("next/navigation", () => ({ usePathname: () => "/test" }));

const { DataTable } = await import("@components/table/DataTable");

type Row = { id: string };

const columns: ColumnDef<Row>[] = [
  { id: "id", accessorKey: "id", header: "ID" },
];

afterEach(cleanup);

function renderServerTable(
  pagination: { pageIndex: number; pageSize: number } | undefined,
  onPaginationChange: (p: { pageIndex: number; pageSize: number }) => void,
) {
  let table!: Table<Row>;
  render(
    <DataTable
      columns={columns}
      data={undefined}
      manualPagination
      pagination={pagination}
      onPaginationChange={onPaginationChange}
      showSearchAndFilters
    >
      {(t) => {
        table = t;
        return null;
      }}
    </DataTable>,
  );
  // The first page change after mount is ignored by DataTable.
  act(() => table.setPageIndex(0));
  return table;
}

describe("DataTable server-side pagination", () => {
  // Regression: switching traffic direction while events were loading threw
  // "Cannot read properties of undefined (reading 'pageIndex')".
  it("resets the page while server data is still loading", () => {
    const onPaginationChange = vi.fn();
    const table = renderServerTable(undefined, onPaginationChange);

    expect(() => act(() => table.setPageIndex(0))).not.toThrow();
    expect(onPaginationChange).toHaveBeenLastCalledWith({
      pageIndex: 0,
      pageSize: 25,
    });
  });

  it("applies page changes to the pagination it was given", () => {
    const onPaginationChange = vi.fn();
    const table = renderServerTable(
      { pageIndex: 2, pageSize: 25 },
      onPaginationChange,
    );

    act(() => table.nextPage());

    expect(onPaginationChange).toHaveBeenLastCalledWith({
      pageIndex: 3,
      pageSize: 25,
    });
  });
});

describe("DataTable saved pagination", () => {
  afterEach(() => localStorage.clear());

  // A page index saved with a size that's no longer offered pointed past
  // the rows once the size moved to the closest option, leaving the table empty.
  it("starts on the first page when the saved size is no longer offered", () => {
    localStorage.setItem(
      "netbird-table-pagination/test",
      JSON.stringify({ pageIndex: 1, pageSize: 10 }),
    );
    const data = Array.from({ length: 20 }, (_, i) => ({ id: `${i}` }));
    const { container } = render(
      <DataTable columns={columns} data={data} showSearchAndFilters={false} />,
    );
    expect(container.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(
      20,
    );
  });
});

describe("normalizePageSize", () => {
  it("moves sizes that are no longer offered to the closest option", () => {
    expect(normalizePageSize(10, 25)).toBe(25);
    expect(normalizePageSize(1000, 25)).toBe(500);
    expect(normalizePageSize(30, 25)).toBe(25);
  });

  it("keeps offered sizes and the table's own initial size", () => {
    expect(normalizePageSize(250, 25)).toBe(250);
    expect(normalizePageSize(10000, 10000)).toBe(10000);
    expect(normalizePageSize(3, 3)).toBe(3);
  });
});
