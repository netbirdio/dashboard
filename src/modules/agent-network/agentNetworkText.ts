import { type ReactNode, useCallback } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { MessageId } from "@/i18n/translate";

type Values = Record<string, string | number | Date>;
type RichValues = Record<
  string,
  string | number | Date | ((chunks: ReactNode) => ReactNode)
>;

export function useAgentNetworkText() {
  const translate = useTranslations();

  const tr = useCallback(
    (id: MessageId | (string & {}), values?: Values) =>
      values
        ? translate(id as MessageId, values as never)
        : translate(id as MessageId),
    [translate],
  );

  const rich = useCallback(
    (id: MessageId | (string & {}), values: RichValues) =>
      translate.rich(id as MessageId, values as never),
    [translate],
  );

  return { tr, rich };
}

export type AgentNetworkText = ReturnType<typeof useAgentNetworkText>;
