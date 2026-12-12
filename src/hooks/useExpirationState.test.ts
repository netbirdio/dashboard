import { useExpirationState } from "@hooks/useExpirationState";
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";

it("keeps zero and retains the duration draft across toggles", () => {
  const { result } = renderHook(() =>
    useExpirationState({
      enabled: true,
      expirationInSeconds: 0,
      timeRange: ["minutes", "hours", "days"],
    }),
  );
  expect(result.current[2]).toBe("0");
  expect(result.current[4]).toBe("minutes");

  const [, setEnabled, , setValue, , setUnit] = result.current;
  act(() => {
    setValue("3");
    setUnit("hours");
    setEnabled(false);
  });
  act(() => setEnabled(true));
  expect(result.current[2]).toBe("3");
  expect(result.current[4]).toBe("hours");
});
