import { convertToSeconds } from "@hooks/useTimeFormatter";

type Expiration = {
  enabled: boolean;
  value: string;
  unit: string;
};

type SavedExpiration = Expiration & { seconds: number };

// Go's time.Duration limit in whole seconds.
const MAX_DURATION_SECONDS = 9_223_372_036;

const INVALID_ERROR = "Enter a valid duration.";
const MIN_ERROR = "Enter a duration of 0 or more.";
const MAX_ERROR = "Enter a duration of at most 9,223,372,036 seconds.";

const validLogin = (seconds: number) =>
  seconds >= 3600 && seconds <= 180 * 86400;

// The displayed value may be rounded. Only convert a changed value or unit.
export function resolveExpiration(
  kind: "login" | "inactivity",
  saved: SavedExpiration,
  draft: Expiration,
): SavedExpiration | { error: string; seconds?: never; enabled?: never } {
  if (!draft.enabled) {
    // Management validates login duration even when expiration is disabled.
    if (kind === "login" && !validLogin(saved.seconds)) {
      return { enabled: false, seconds: 86400, value: "24", unit: "hours" };
    }
    return { ...saved, enabled: false };
  }

  const edited = draft.value !== saved.value || draft.unit !== saved.unit;
  // An empty field converts to 0, which is a valid inactivity duration. Do not
  // let clearing the field turn into "require login immediately".
  if (kind === "inactivity" && edited && draft.value.trim() === "") {
    return { error: INVALID_ERROR };
  }

  const seconds = edited
    ? convertToSeconds(draft.value, draft.unit)
    : saved.seconds;
  if (!Number.isFinite(seconds)) return { error: INVALID_ERROR };
  if (kind === "login" && !validLogin(seconds)) {
    return { error: "Enter a duration between 1 hour and 180 days." };
  }
  if (seconds > MAX_DURATION_SECONDS) {
    return { error: MAX_ERROR };
  }
  // 0 requires login as soon as the peer disconnects. A small negative edit
  // rounds to 0, so check the entered value too.
  if (seconds < 0 || (edited && Number(draft.value) < 0)) {
    return { error: MIN_ERROR };
  }

  // Rounding can produce -0, which would read as a change from 0.
  return { ...draft, seconds: seconds || 0 };
}

// After a save, a disabled expiration shows its saved value again. Leave the
// draft alone when it was edited, or turned back on, while the request ran.
export function shouldResetDraft(
  saved: { enabled: boolean },
  submitted: Expiration,
  current: Expiration,
) {
  return (
    !saved.enabled &&
    !current.enabled &&
    current.value === submitted.value &&
    current.unit === submitted.unit
  );
}

// The account changed on the server (another admin, or a revalidation).
// Rebase the saved values, and show the new server value in every part of the
// draft the admin has not edited, so an unrelated save never writes the old
// duration back. Returns undefined when the server still matches the saved
// values.
export function rebaseExpiration(
  saved: SavedExpiration,
  draft: Expiration,
  server: { enabled: boolean; seconds: number },
  display: { value: string; unit: string },
): { saved: SavedExpiration; draft: Expiration } | undefined {
  if (server.enabled === saved.enabled && server.seconds === saved.seconds) {
    return undefined;
  }
  const durationEdited =
    draft.value !== saved.value || draft.unit !== saved.unit;
  return {
    saved: { ...server, ...display },
    draft: {
      enabled: draft.enabled !== saved.enabled ? draft.enabled : server.enabled,
      value: durationEdited ? draft.value : display.value,
      unit: durationEdited ? draft.unit : display.unit,
    },
  };
}
