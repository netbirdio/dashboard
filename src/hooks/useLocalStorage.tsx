import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useEventCallback } from "@/hooks/useEventCallback";
import { useEventListener } from "@/hooks/useEventListener";

declare global {
  interface WindowEventMap {
    "local-storage": CustomEvent;
  }
}

type SetValue<T> = Dispatch<SetStateAction<T>>;

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  enabled: boolean = true,
  overrideValue?: T,
): [T, SetValue<T>] {
  const [tempValue, setTempValue] = useState(overrideValue ?? initialValue);
  const isInitialRender = useRef(true);

  // Get from local storage then
  // parse stored json or return initialValue
  const readValue = useCallback((): T => {
    // Prevent build error "window is undefined" but keeps working
    if (typeof window === "undefined") {
      return initialValue;
    }

    if (isInitialRender.current && overrideValue !== undefined) {
      isInitialRender.current = false;
      return overrideValue;
    }

    try {
      const item = window.localStorage.getItem(key);
      return item ? (parseJSON(item) as T) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key “${key}”:`, error);
      return initialValue;
    }
  }, [initialValue, key]);

  // State to store our value
  // Pass initial state function to useState so logic is only executed once
  const [storedValue, setStoredValue] = useState<T>(
    enabled ? readValue : initialValue,
  );
  // The latest value, ahead of the next render: two writes in a row
  // (e.g. two tables saving into one entry) must each build on the last.
  const latest = useRef<{ value: T } | null>(null);

  // Return a wrapped version of useState's setter function that ...
  // ... persists the new value to localStorage.
  const setValue: SetValue<T> = useEventCallback((value) => {
    if (!enabled) {
      setStoredValue(value);
      return;
    }

    // Prevent build error "window is undefined" but keeps working
    if (typeof window === "undefined") {
      console.warn(
        `Tried setting localStorage key “${key}” even though environment is not a client`,
      );
    }

    // Allow value to be a function, so we have the same API as useState
    const current = latest.current ? latest.current.value : storedValue;
    const newValue = value instanceof Function ? value(current) : value;
    // Kept in memory even when it can't be saved, e.g. with storage full or blocked.
    latest.current = { value: newValue };
    setStoredValue(newValue);

    try {
      // Remove the key when passing null or undefined
      if (newValue === null || newValue === undefined) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(newValue));
      }
    } catch (error) {
      console.warn(`Error setting localStorage key “${key}”:`, error);
    }

    // Tells the other hooks on the page, even when saving failed. It names
    // the key, so hooks reading other keys skip it, and carries the value,
    // so hooks reading this key don't fall back to what's saved.
    window.dispatchEvent(
      new CustomEvent("local-storage", { detail: { key, value: newValue } }),
    );
  });

  useEffect(() => {
    if (!enabled) return;
    const value = readValue();
    latest.current = { value };
    setStoredValue(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStorageChange = useCallback(
    (event: StorageEvent | CustomEvent) => {
      if (!enabled) return;
      const changedKey =
        (event as StorageEvent).key ?? (event as CustomEvent).detail?.key;
      if (changedKey && changedKey !== key) return;
      const detail = (event as CustomEvent).detail;
      const value =
        detail && "value" in detail ? (detail.value as T) : readValue();
      latest.current = { value };
      setStoredValue(value);
    },
    [key, readValue],
  );

  useEffect(() => {
    if (overrideValue) {
      setValue(overrideValue);
      setStoredValue(overrideValue);
    }
  }, []);

  // this only works for other documents, not the current one
  useEventListener("storage", handleStorageChange);

  // this is a custom event, triggered in writeValueToLocalStorage
  // See: useLocalStorage()
  useEventListener("local-storage", handleStorageChange);

  if (!enabled) {
    return [tempValue, setTempValue];
  }
  return [storedValue, setValue];
}

// A wrapper for "JSON.parse()"" to support "undefined" value
function parseJSON<T>(value: string | null): T | undefined {
  try {
    return value === "undefined" ? undefined : JSON.parse(value ?? "");
  } catch {
    console.log("parsing error on", { value });
    return undefined;
  }
}
