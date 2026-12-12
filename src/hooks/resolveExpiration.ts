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
const MIN_ERROR = "Enter a duration of at least 1 minute.";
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
  if (!edited && kind === "inactivity" && saved.enabled) {
    // A stored 0 is kept as it is. Anything below 0, or beyond what
    // management accepts, would expire peers at once or be rejected.
    if (!Number.isFinite(saved.seconds)) return { error: INVALID_ERROR };
    if (saved.seconds > MAX_DURATION_SECONDS) return { error: MAX_ERROR };
    if (saved.seconds < 0) return { error: MIN_ERROR };
    return saved;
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
  // Only edits have a one-minute minimum. API values can be shorter.
  if (seconds < (edited ? 60 : 1)) {
    return { error: MIN_ERROR };
  }

  return { ...draft, seconds };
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
