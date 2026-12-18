import {
  ENABLED_COLUMN_CLASS,
  type EnabledColumnBreakpoint,
} from "@components/table/enabledColumnClass";
import type {
  ColumnDef,
  ColumnOrderState,
  HeaderContext,
  VisibilityState,
} from "@tanstack/react-table";
import { useIs2xl, useIsXl } from "@utils/responsive";
import { isValidElement, type ReactNode, useMemo } from "react";
import type { TableSettings } from "@/hooks/useTableSettings";

// Which columns a user may change, and the order and visibility
// TanStack gets from the saved settings.

type ColumnLayout = { order: string[]; hidden: string[]; shown: string[] };

/** The text of a rendered header, e.g. "Name" from `<DataTableHeader>Name</DataTableHeader>`. */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return "";
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return textOf(node.props.children);
  }
  return "";
}

/**
 * Columns a user may show, hide and move: those with a label.
 * Columns without one (selection, row actions, status icons)
 * and columns the table itself hides, such as filter-only ones,
 * keep their place and stay as the table set them.
 */
export function getConfigurableIds(
  columns: { id: string; label: string }[],
  tableVisibility: VisibilityState,
): string[] {
  return columns
    .filter(({ id, label }) => label.trim() && tableVisibility[id] !== false)
    .map(({ id }) => id);
}

/** The user's order of the configurable columns, with new columns at their default place. */
export function orderConfigurable(
  configurableIds: string[],
  savedOrder: string[],
): string[] {
  const known = [...new Set(savedOrder)].filter((id) =>
    configurableIds.includes(id),
  );
  const result = [...known];
  configurableIds.forEach((id, defaultIndex) => {
    if (result.includes(id)) return;
    // Insert after the column that precedes it by default,
    // so a column added in a release lands where the table puts it.
    const previous = configurableIds
      .slice(0, defaultIndex)
      .reverse()
      .find((other) => result.includes(other));
    const at = previous === undefined ? 0 : result.indexOf(previous) + 1;
    result.splice(at, 0, id);
  });
  return result;
}

/**
 * The full column order for TanStack.
 * Configurable columns take the slots configurable columns have by default,
 * so fixed ones like the selection checkbox or the row menu never move.
 */
export function getColumnOrder(
  allIds: string[],
  configurableIds: string[],
  savedOrder: string[],
): string[] {
  const ordered = orderConfigurable(configurableIds, savedOrder);
  let next = 0;
  return allIds.map((id) =>
    configurableIds.includes(id) ? ordered[next++] : id,
  );
}

/**
 * The table's own visibility with the user's hidden columns on top.
 * One column always stays, even if what's saved hides them all,
 * since the settings button lives in the header row.
 */
export function getColumnVisibility(
  tableVisibility: VisibilityState,
  configurableIds: string[],
  hidden: string[],
): VisibilityState {
  const visibility = { ...tableVisibility };
  const hiddenIds = configurableIds.filter((id) => hidden.includes(id));
  const kept = hiddenIds.length === configurableIds.length ? 1 : 0;
  hiddenIds.slice(kept).forEach((id) => (visibility[id] = false));
  return visibility;
}

/**
 * The layout to save after a change in the menu.
 * A table can show fewer columns in one place than in another under the
 * same id, so choices for columns this table doesn't offer right now
 * are kept, and they keep their place in the saved order.
 */
export function mergeLayout(
  saved: ColumnLayout,
  next: ColumnLayout,
  configurableIds: string[],
): ColumnLayout {
  const order: string[] = [];
  let taken = 0;
  [...new Set(saved.order)].forEach((id) => {
    if (!configurableIds.includes(id)) order.push(id);
    else if (taken < next.order.length) order.push(next.order[taken++]);
  });
  order.push(...next.order.slice(taken));
  const keepOthers = (ids: string[], nextIds: string[]) => [
    ...ids.filter((id) => !configurableIds.includes(id)),
    ...nextIds,
  ];
  return {
    order: [...new Set(order)],
    hidden: keepOthers(saved.hidden, next.hidden),
    shown: keepOthers(saved.shown, next.shown),
  };
}

/**
 * Columns the screen hides right now: those with `hiddenBelow`
 * on a screen narrower than that, unless the user switched them on.
 */
export function getScreenHiddenIds(
  columns: { id: string; hiddenBelow?: EnabledColumnBreakpoint }[],
  reached: Record<EnabledColumnBreakpoint, boolean>,
  shown: string[] = [],
): string[] {
  return columns
    .filter(
      ({ id, hiddenBelow }) =>
        hiddenBelow && !reached[hiddenBelow] && !shown.includes(id),
    )
    .map(({ id }) => id);
}

/**
 * What to save when the menu leaves `offIds` switched off.
 * A column the screen hides by default is only saved as hidden
 * when the user had hidden it themselves, so it comes back on a wider screen;
 * switched on, it is saved as shown and stays at every width.
 */
export function resolveScreenHidden(
  saved: Pick<ColumnLayout, "hidden" | "shown">,
  offIds: string[],
  configurableIds: string[],
  screenHiddenByDefault: string[],
): Pick<ColumnLayout, "hidden" | "shown"> {
  const byScreen = (id: string) => screenHiddenByDefault.includes(id);
  return {
    hidden: offIds.filter((id) => !byScreen(id) || saved.hidden.includes(id)),
    shown: configurableIds.filter(
      (id) =>
        !offIds.includes(id) && (byScreen(id) || saved.shown.includes(id)),
    ),
  };
}

function columnId<TData, TValue>(def: ColumnDef<TData, TValue>) {
  if (def.id) return def.id;
  const accessorKey = (def as { accessorKey?: string }).accessorKey;
  return accessorKey?.replaceAll(".", "_");
}

/**
 * Reads a column's label without rendering it.
 * Header functions are called with an empty context here,
 * so one that needs its context, or calls hooks, should set `meta.label`.
 */
function labelOf<TData, TValue>(def: ColumnDef<TData, TValue>): string {
  if (def.meta?.label !== undefined) return def.meta.label;
  const { header } = def;
  if (typeof header === "string") return header;
  if (typeof header !== "function") return "";
  try {
    return textOf(
      header({} as HeaderContext<TData, TValue>) as ReactNode,
    ).trim();
  } catch {
    return "";
  }
}

export type ColumnLayoutState = {
  labels: Record<string, string>;
  /** Columns with a label, in default order. */
  configurableIds: string[];
  layout: ColumnLayout;
  /** Saves the order and the columns the menu leaves switched off. */
  setLayout: (layout: Pick<ColumnLayout, "order" | "hidden">) => void;
  columnOrder: ColumnOrderState | undefined;
  columnVisibility: VisibilityState;
  /** Columns the screen hides right now. */
  screenHiddenIds: string[];
  /** Columns the screen would hide if the user had switched none of them on. */
  screenHiddenByDefault: string[];
  /** Classes that hide a column on narrower screens, by column id. */
  screenClassNames: Record<string, string>;
};

const emptyList: string[] = [];

export function useColumnLayout<TData, TValue>(
  columns: ColumnDef<TData, TValue>[],
  tableVisibility: VisibilityState,
  enabled: boolean,
  settings: TableSettings,
  updateSettings: (patch: TableSettings) => void,
): ColumnLayoutState {
  const order = settings.order ?? emptyList;
  const hidden = settings.hidden ?? emptyList;
  const shown = settings.shown ?? emptyList;
  const layout = useMemo(
    () => ({ order, hidden, shown }),
    [order, hidden, shown],
  );
  const isXl = useIsXl();
  const is2xl = useIs2xl();

  const described = useMemo(
    () =>
      columns.flatMap((def) => {
        const id = columnId(def);
        return id
          ? [{ id, label: labelOf(def), hiddenBelow: def.meta?.hiddenBelow }]
          : [];
      }),
    [columns],
  );

  const configurableIds = useMemo(
    () => (enabled ? getConfigurableIds(described, tableVisibility) : []),
    [enabled, described, tableVisibility],
  );

  const { screenHiddenIds, screenHiddenByDefault, screenClassNames } =
    useMemo(() => {
      const reached = { xl: isXl, "2xl": is2xl };
      const userShown = enabled ? layout.shown : emptyList;
      return {
        screenHiddenIds: getScreenHiddenIds(described, reached, userShown),
        screenHiddenByDefault: getScreenHiddenIds(described, reached),
        // CSS hides the column rather than this hook,
        // so the first paint is right before the screen size is known.
        screenClassNames: Object.fromEntries(
          described.flatMap(({ id, hiddenBelow }) =>
            hiddenBelow && !userShown.includes(id)
              ? [[id, ENABLED_COLUMN_CLASS[hiddenBelow]]]
              : [],
          ),
        ),
      };
    }, [described, enabled, layout.shown, isXl, is2xl]);

  const setLayout = (next: Pick<ColumnLayout, "order" | "hidden">) =>
    updateSettings(
      mergeLayout(
        layout,
        {
          order: next.order,
          ...resolveScreenHidden(
            layout,
            next.hidden,
            configurableIds,
            screenHiddenByDefault,
          ),
        },
        configurableIds,
      ),
    );

  const labels = useMemo(
    () => Object.fromEntries(described.map(({ id, label }) => [id, label])),
    [described],
  );

  const columnOrder = useMemo(
    () =>
      enabled
        ? getColumnOrder(
            described.map(({ id }) => id),
            configurableIds,
            layout.order,
          )
        : undefined,
    [enabled, described, configurableIds, layout.order],
  );

  const columnVisibility = useMemo(
    () =>
      enabled
        ? getColumnVisibility(tableVisibility, configurableIds, layout.hidden)
        : tableVisibility,
    [enabled, tableVisibility, configurableIds, layout.hidden],
  );

  return {
    labels,
    configurableIds,
    layout,
    setLayout,
    columnOrder,
    columnVisibility,
    screenHiddenIds,
    screenHiddenByDefault,
    screenClassNames,
  };
}
