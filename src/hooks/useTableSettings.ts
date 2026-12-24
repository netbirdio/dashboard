import { useMemo } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";

/** One localStorage entry for every table's saved settings, keyed by its id. */
export const TABLE_SETTINGS_KEY = "netbird-table-settings";

export type TableSettings = {
  /** Configurable column ids in the user's order. */
  order?: string[];
  hidden?: string[];
  /** Columns the user switched on although the table hides them on narrower screens. */
  shown?: string[];
  pageSize?: number;
};

type TableSettingsStore = Record<string, TableSettings>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const stringList = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === "string")
    ? (value as string[])
    : undefined;

/**
 * A table's saved settings, keeping only the fields that are still valid.
 * What's saved can predate a change to its shape, or be edited by hand,
 * and a bad value must not break the table.
 */
export function readTableSettings(value: unknown): TableSettings {
  if (!isRecord(value)) return {};
  const { order, hidden, shown, pageSize } = value;
  const settings: TableSettings = {
    order: stringList(order),
    hidden: stringList(hidden),
    shown: stringList(shown),
    pageSize:
      typeof pageSize === "number" && Number.isInteger(pageSize) && pageSize > 0
        ? pageSize
        : undefined,
  };
  (Object.keys(settings) as (keyof TableSettings)[]).forEach((key) => {
    if (settings[key] === undefined) delete settings[key];
  });
  return settings;
}

/** The store with one table's settings changed; an emptied entry is dropped. */
export function updateTableSettings(
  store: unknown,
  id: string,
  patch: TableSettings,
): TableSettingsStore {
  const current = (isRecord(store) ? store : {}) as TableSettingsStore;
  const next: TableSettings = { ...readTableSettings(current[id]), ...patch };
  (Object.keys(next) as (keyof TableSettings)[]).forEach((key) => {
    if (next[key] === undefined) delete next[key];
  });
  const { [id]: _previous, ...others } = current;
  return Object.keys(next).length > 0 ? { ...others, [id]: next } : others;
}

/**
 * The saved settings of one table.
 * Without an id nothing is read or saved, and changes last until reload.
 */
export function useTableSettings(
  id: string | undefined,
): [TableSettings, (patch: TableSettings) => void] {
  const [store, setStore] = useLocalStorage<unknown>(
    TABLE_SETTINGS_KEY,
    {},
    !!id,
  );
  const key = id ?? "";
  const entry = isRecord(store) ? store[key] : undefined;
  const settings = useMemo(() => readTableSettings(entry), [entry]);
  return [
    settings,
    (patch) =>
      setStore((current: unknown) => updateTableSettings(current, key, patch)),
  ];
}
