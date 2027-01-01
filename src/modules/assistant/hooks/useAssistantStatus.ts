"use client";

import type { EveMessage } from "eve/react";
import { useMemo } from "react";
import type { Translate } from "@/i18n/translate";
import { englishTranslations } from "@/i18n/translate";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { ChatStatus } from "../lib/chat-session";
import { rendersTrailRow } from "../lib/contract";
import { isRunningToolPart } from "../lib/convert";
import { toolLabel } from "../lib/tools";

// Status-line labels; `t` resolves the message for the active locale.
const STATUS_LABELS = {
  thinking: "assistant.thinking",
  working: "assistant.working",
  preparingQuestion: "assistant.prepareAQuestion",
} as const;

const STATUS_MAX_CHARS = 52;
const REASONING_TAIL_CHARS = 4_000;
const CLAUSE_MAX_CHARS = STATUS_MAX_CHARS * 4;

const STATUS_FILLER = [
  /^(ok(ay)?|so|now|alright|right|hmm+|well|actually|but|and|also)\b[\s,:—-]*/i,
  /^(let me|let's|i'll|i will|i need to|i should|i want to|i have to|i must|i can|we need to|we should)\s+/i,
  /^(i'?m|i am|we'?re|we are)\s+/i,
  /^(first|next|then|finally|however|therefore|basically|essentially)\b[\s,:—-]*/i,
  /^(the user (is )?(asking|wants|said|says|means|wrote)( for| to| that)?)\s*/i,
  /^(i think|it (looks|seems) like|apparently|presumably)\s+/i,
];

export function thinkingStatus(reasoning: string): string | null {
  const clauses = reasoning
    .slice(-REASONING_TAIL_CHARS)
    .split(/[.!?\n]+/)
    .map((c) => c.trim());
  let clause = (clauses.findLast(Boolean) ?? "").slice(0, CLAUSE_MAX_CHARS);

  for (let prev = ""; prev !== clause; ) {
    prev = clause;
    for (const pattern of STATUS_FILLER) clause = clause.replace(pattern, "");
  }
  clause = clause.trim();
  if (clause.length < 12) return null;

  if (clause.length > STATUS_MAX_CHARS) {
    const cut = clause.slice(0, STATUS_MAX_CHARS);
    const lastSpace = cut.lastIndexOf(" ");
    clause =
      (lastSpace > STATUS_MAX_CHARS / 2 ? cut.slice(0, lastSpace) : cut) + "…";
  }
  clause = clause.replace(/[,;:\s]+(…)?$/, "$1");
  return clause.charAt(0).toUpperCase() + clause.slice(1);
}

interface StatusLineInput {
  messages: readonly EveMessage[];
  status: ChatStatus;
  toolLoopBusy: boolean;
  questionShown: boolean;
}

function deriveStatusLine(
  { messages, status, toolLoopBusy, questionShown }: StatusLineInput,
  t: Translate,
): string | null {
  const running =
    status === "submitted" || status === "streaming" || toolLoopBusy;
  if (!running) return null;

  const last = messages.at(-1);
  if (status === "submitted" || last?.role !== "assistant") {
    return t(STATUS_LABELS.thinking);
  }

  for (let i = last.parts.length - 1; i >= 0; i--) {
    const part = last.parts[i];
    if (!part) continue;
    if (part.type === "text" && part.text.trim()) return null;
    if (part.type === "dynamic-tool") {
      const name = part.toolName;
      if (isRunningToolPart(part)) {
        if (name === "ask_question" && !questionShown) return t(STATUS_LABELS.preparingQuestion);
        if (rendersTrailRow(name)) return null;
        return toolLabel(name, true, t);
      }
      return t(STATUS_LABELS.working);
    }
    if (part.type === "reasoning" && part.text) {
      // Reasoning is signed by the provider, so its `[PEER_1]` tokens cannot be restored:
      // a line that still holds one is not shown.
      const line = thinkingStatus(part.text);
      return line && !/\[[A-Z][A-Z_]*_[a-z2-7]{6,}\]/.test(line) ? line : t(STATUS_LABELS.thinking);
    }
  }
  return t(STATUS_LABELS.thinking);
}

export function useAssistantStatus(input: StatusLineInput): string | null {
  const { messages, status, toolLoopBusy, questionShown } = input;
  const t = useTranslations();
  return useMemo(
    () => deriveStatusLine({ messages, status, toolLoopBusy, questionShown }, t),
    [messages, status, toolLoopBusy, questionShown, t],
  );
}
