import FullTooltip from "@components/FullTooltip";
import { IconDirectionSign } from "@tabler/icons-react";
import { cn } from "@utils/helpers";
import * as React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { Peer } from "@/interfaces/Peer";
import { useHasExitNodes } from "@/modules/exit-node/useHasExitNodes";
import { usePeerExitNode } from "@/modules/exit-nodes/usePeerExitNode";

type Props = {
  peer: Peer;
};

/**
 * Marks a peer that routes internet traffic: one in an exit node, or one
 * with a legacy 0.0.0.0/0 route not converted to an exit node yet. Green
 * when it is applied automatically.
 */
export const ExitNodePeerIndicator = ({ peer }: Props) => {
  const t = useTranslations();
  const { exitNode } = usePeerExitNode(peer.id);
  const legacy = useHasExitNodes(peer);

  let autoApplied: boolean;
  let tooltip: React.ReactNode;
  if (exitNode) {
    autoApplied = exitNode.enabled && exitNode.auto_apply;
    tooltip = t.rich(
      autoApplied
        ? "exitNode.peerExitNodeAutoAppliedTooltip"
        : "exitNode.peerExitNodeManualTooltip",
      {
        name: (chunks) => (
          <span className={"text-white font-medium"}>{chunks}</span>
        ),
        exitNodeName: exitNode.name,
        disabled: exitNode.enabled ? "false" : "true",
      },
    );
  } else if (legacy.hasExitNode) {
    autoApplied = legacy.skipAutoApply === false;
    tooltip = autoApplied
      ? t("exitNode.autoAppliedTooltip")
      : t("exitNode.exitNodeTooltip");
  } else {
    return null;
  }

  return (
    <FullTooltip content={<div className={"text-xs max-w-xs"}>{tooltip}</div>}>
      <IconDirectionSign
        size={15}
        className={cn(
          "shrink-0",
          autoApplied ? "text-green-400" : "text-yellow-400",
        )}
        data-testid={"peer-exit-node-indicator"}
      />
    </FullTooltip>
  );
};
