import type { MessageId, Translate } from "@/i18n/translate";
import { englishTranslations } from "@/i18n/translate";
import { MODEL_REFUSAL_LABELS, MODEL_REFUSALS, SESSION_UNAVAILABLE_CODE } from "./contract";

// A matched refusal's English text maps back to its key so it can be shown translated.
const REFUSAL_BY_TEXT = new Map<string, keyof typeof MODEL_REFUSALS>(
  Object.entries(MODEL_REFUSALS).map(([key, text]) => [text, key as keyof typeof MODEL_REFUSALS]),
);

export const ERROR_MESSAGES = {
  sessionExpired: "Your session expired. Reload the page and sign in again.",
  wrongAddress:
    "The assistant service isn't available at this address. Ask your administrator to check the dashboard's assistant configuration.",
  tooManyRequests: "Too many requests — give it a moment and try again.",
  temporarilyUnavailable:
    "The assistant service is temporarily unavailable. It may be restarting — try again in a minute.",
  requestFailed:
    "The assistant couldn't complete that request. Try again in a moment.",
  timeout: "The assistant took too long to respond. Try again in a moment.",
  unreachable:
    "Can't reach the assistant service — it looks offline or is restarting. Try again in a minute, or contact your administrator if it keeps happening.",
  unexpected:
    "The assistant ran into an unexpected problem. Try again in a moment.",
  chatTooLong: "This chat is too long. Start a new one to continue.",
} as const;

// The catalog ids for the fixed texts above; `t` picks the message for the active locale.
export const ERROR_LABELS: Record<keyof typeof ERROR_MESSAGES, MessageId> = {
  sessionExpired: "assistant.sessionExpired",
  wrongAddress: "assistant.wrongAddress",
  tooManyRequests: "assistant.tooManyRequests",
  temporarilyUnavailable: "assistant.temporarilyUnavailable",
  requestFailed: "assistant.requestFailed",
  timeout: "assistant.timeout",
  unreachable: "assistant.unreachable",
  unexpected: "assistant.unexpected",
  chatTooLong: "assistant.chatTooLong",
};

export class AssistantHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "AssistantHttpError";
  }
}

// Never echoes the body: it may be a proxy error page.
function fallbackFailure(status: number, t: Translate): string {
  if (status === 401) return t(ERROR_LABELS.sessionExpired);
  if (status === 404) return t(ERROR_LABELS.wrongAddress);
  if (status === 429) return t(ERROR_LABELS.tooManyRequests);
  if (status >= 500) return t(ERROR_LABELS.temporarilyUnavailable);
  return t(ERROR_LABELS.requestFailed);
}

export const serverFailure = (
  status: number,
  body: string,
  t: Translate = englishTranslations,
): { code?: string; message: string } => {
  let parsed: { code?: unknown; message?: unknown } | null = null;
  try {
    parsed = JSON.parse(body);
  } catch {
    // Not JSON, e.g. a proxy error page.
  }
  if (typeof parsed?.code === "string" && parsed.code && typeof parsed.message === "string" && parsed.message) {
    return { code: parsed.code, message: parsed.message };
  }
  return { message: fallbackFailure(status, t) };
};

export function isUnresumableSession(err: unknown): boolean {
  return err instanceof AssistantHttpError && err.status === 403 && err.code === SESSION_UNAVAILABLE_CODE;
}

export function describeAssistantError(
  err: unknown,
  t: Translate = englishTranslations,
): string {
  if (err instanceof AssistantHttpError) {
    // A refusal arrives as the server's message; show it in the active locale.
    const refusal = REFUSAL_BY_TEXT.get(err.message);
    return refusal ? t(MODEL_REFUSAL_LABELS[refusal]) : err.message;
  }
  if ((err as Error)?.name === "TimeoutError") return t(ERROR_LABELS.timeout);
  if (err instanceof TypeError) return t(ERROR_LABELS.unreachable);
  if ((err as Error)?.name === "SESSION_TOKEN_LIMIT_REACHED") return t(ERROR_LABELS.chatTooLong);
  const message = (err as Error)?.message;
  const refusalKey = typeof message === "string" ? REFUSAL_BY_TEXT.get(message) : undefined;
  if (refusalKey) return t(MODEL_REFUSAL_LABELS[refusalKey]);
  // Raw error text can name internal hosts, providers or billing state, so it is never shown.
  return t(ERROR_LABELS.unexpected);
}
