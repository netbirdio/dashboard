import { ToggleSwitch } from "@components/ToggleSwitch";
import * as React from "react";
import { ExitNode } from "@/interfaces/ExitNode";
import { useTranslations } from "@/i18n/LocaleProvider";
import { useExitNodes } from "@/modules/exit-nodes/ExitNodesProvider";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";

type Props = {
  exitNode: ExitNode;
};

export default function ExitNodeActiveCell({ exitNode }: Readonly<Props>) {
  const t = useTranslations();
  const permission = useExitNodePermissions();
  const { updateExitNode } = useExitNodes();

  const toggle = (enabled: boolean) =>
    updateExitNode(
      exitNode,
      { enabled },
      enabled
        ? t("exitNode.enableSuccess")
        : t("exitNode.disableSuccess"),
    );

  return (
    <div className={"flex"} onClick={(e) => e.stopPropagation()}>
      <ToggleSwitch
        checked={exitNode.enabled}
        size={"small"}
        onClick={() => toggle(!exitNode.enabled)}
        disabled={!permission?.update}
        aria-label={t("exitNode.enableNamedAria", { name: exitNode.name })}
      />
    </div>
  );
}
