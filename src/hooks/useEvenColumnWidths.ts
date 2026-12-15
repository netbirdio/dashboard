import { useLayoutEffect } from "react";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

type ColumnSize = {
  /** Content width of the column at max-content table width. */
  natural: number;
  fit: boolean;
  /** Shares the spare width nobody wants with the other fill columns, even when `fit`. */
  fill?: boolean;
  minWidth?: number;
  wanted?: number;
  minContent?: number;
};

function fillEvenly(wants: number[], amount: number): number[] {
  const given = wants.map(() => 0);
  let left = amount;
  let open = wants.flatMap((want, i) => (want > 0 ? [i] : []));
  while (open.length > 0 && left > 0) {
    const share = left / open.length;
    const stillWanting: number[] = [];
    open.forEach((i) => {
      const portion = Math.min(wants[i] - given[i], share);
      given[i] += portion;
      left -= portion;
      if (given[i] < wants[i]) stillWanting.push(i);
    });
    if (stillWanting.length === open.length) break;
    open = stillWanting;
  }
  return given;
}

/**
 * Widths for columns that should fill `available` pixels.
 * Spare room first goes to columns that want more than their content width,
 * in equal shares up to what each wants; the rest goes in equal shares
 * to every visible column that isn't `fit`,
 * or only to the `fill` columns when there are any.
 * Missing room comes out of the columns that aren't `fit`, in proportion to
 * how far each can shrink: a `minWidth` column down to its content width
 * capped at `minWidth`, any other down to its min-content width,
 * where its text wraps.
 */
export function distributeColumnWidths(
  columns: ColumnSize[],
  available: number,
): number[] {
  const natural = columns.map((c) => c.natural);
  const spare = available - sum(natural);
  let widths: number[];
  if (spare >= 0) {
    // Hidden columns measure 0 and get no share.
    const grows = columns.map((c) => !c.fit && c.natural > 0);
    const given = fillEvenly(
      columns.map((c, i) =>
        grows[i] ? Math.max(0, (c.wanted ?? 0) - c.natural) : 0,
      ),
      spare,
    );
    const fills = columns.map((c) => !!c.fill && c.natural > 0);
    const sharing = fills.some(Boolean) ? fills : grows;
    const share = Math.max(
      0,
      (spare - sum(given)) / sharing.filter(Boolean).length,
    );
    widths = natural.map(
      (width, i) => width + given[i] + (sharing[i] ? share : 0),
    );
  } else {
    const floors = columns.map((c) => {
      if (c.fit) return c.natural;
      if (c.minWidth !== undefined) return Math.min(c.natural, c.minWidth);
      return Math.min(c.natural, c.minContent ?? c.natural);
    });
    const shrinkable = sum(natural) - sum(floors);
    const ratio = shrinkable > 0 ? Math.min(1, -spare / shrinkable) : 0;
    widths = natural.map((width, i) => width - (width - floors[i]) * ratio);
  }
  return widths.map(Math.floor);
}

/**
 * Gives every column its content width plus an equal share of the spare width,
 * instead of the browser's share in proportion to the content width.
 * Header cells marked `data-fit` keep their content width.
 * Header cells marked `data-fill` share the spare width among themselves.
 * Cell content marked `data-wanted-width` gets room up to that width first.
 * When the table is too narrow, `data-min-width` columns shrink instead,
 * but never below their content width capped at `data-min-width`.
 */
export function useEvenColumnWidths(
  table: HTMLTableElement | null,
  enabled: boolean,
  /** Changes when columns show or hide without their cells being added or removed. */
  layoutKey = "",
) {
  useLayoutEffect(() => {
    const container = table?.parentElement;
    if (!enabled || !table || !container) return;

    const getHeaders = () => Array.from(table.tHead?.rows[0]?.cells ?? []);

    const measure = () => {
      const headers = getHeaders();

      // At max-content width, each column takes exactly its content width.
      // The table's min-w-full and max-w-full would stretch or squeeze it.
      headers.forEach((th) => th.style.removeProperty("width"));
      table.style.setProperty("width", "max-content");
      table.style.setProperty("min-width", "0");
      table.style.setProperty("max-width", "none");
      const natural = headers.map((th) => th.getBoundingClientRect().width);
      table.style.setProperty("width", "min-content");
      const minContent = headers.map((th) => th.getBoundingClientRect().width);
      table.style.removeProperty("width");
      table.style.removeProperty("max-width");

      const wanted = headers.map(() => 0);
      table
        .querySelectorAll<HTMLElement>("[data-wanted-width]")
        .forEach((element) => {
          const cell = element.closest("td");
          if (!cell || cell.colSpan > 1 || cell.closest("table") !== table)
            return;
          wanted[cell.cellIndex] = Math.max(
            wanted[cell.cellIndex] ?? 0,
            Number(element.dataset.wantedWidth),
          );
        });

      const widths = distributeColumnWidths(
        headers.map((th, i) => ({
          natural: natural[i],
          fit: !!th.dataset.fit,
          fill: !!th.dataset.fill,
          minWidth: th.dataset.minWidth
            ? Number(th.dataset.minWidth)
            : undefined,
          wanted: wanted[i],
          minContent: minContent[i],
        })),
        container.clientWidth,
      );
      headers.forEach((th, i) =>
        th.style.setProperty("width", `${widths[i]}px`),
      );
      // Shrinking columns report a min-content width of 0,
      // so without this the table squeezes them below their floor.
      table.style.setProperty("min-width", `${sum(widths)}px`);
    };

    let frame = 0;
    // Font loading can finish after cleanup,
    // and a late measure would leave widths that nothing removes.
    let cancelled = false;
    const scheduleMeasure = () => {
      if (frame || cancelled) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    measure();
    document.fonts?.ready.then(scheduleMeasure);
    // Re-measure when rows or text change, or the table's room changes.
    const mutationObserver = new MutationObserver(scheduleMeasure);
    mutationObserver.observe(table, {
      childList: true,
      subtree: true,
      characterData: true,
      attributeFilter: ["data-wanted-width"],
    });
    // A `display: table` ancestor never gets narrower than the widths set here,
    // so the container stops shrinking with the page.
    // The parent of that ancestor still follows the room there really is.
    let tableBox: HTMLElement | null = container.parentElement;
    while (tableBox && getComputedStyle(tableBox).display !== "table") {
      tableBox = tableBox.parentElement;
    }
    const observed = [container, tableBox?.parentElement].filter(
      (element): element is HTMLElement => !!element,
    );
    // The container grows with the rows, so only width changes count.
    let observedWidths = observed.map((element) => element.clientWidth);
    const resizeObserver = new ResizeObserver(() => {
      const current = observed.map((element) => element.clientWidth);
      if (current.every((width, i) => width === observedWidths[i])) return;
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      measure();
      // Measuring changes the container's own width.
      observedWidths = observed.map((element) => element.clientWidth);
    });
    observed.forEach((element) => resizeObserver.observe(element));

    return () => {
      cancelled = true;
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      if (frame) cancelAnimationFrame(frame);
      getHeaders().forEach((th) => th.style.removeProperty("width"));
      table.style.removeProperty("min-width");
    };
  }, [table, enabled, layoutKey]);
}
