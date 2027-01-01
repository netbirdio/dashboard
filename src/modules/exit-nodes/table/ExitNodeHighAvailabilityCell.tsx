import Badge from "@components/Badge";
import Button from "@components/Button";
import FullTooltip from "@components/FullTooltip";
import { cn } from "@utils/helpers";
import { HelpCircle, PlusCircle } from "lucide-react";
import * as React from "react";
import { ExitNode } from "@/interfaces/ExitNode";
import { useTranslations } from "@/i18n/LocaleProvider";
import { getHighAvailability } from "@/modules/exit-nodes/exitNodeHelpers";
import { useExitNodes } from "@/modules/exit-nodes/ExitNodesProvider";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";

type Props = {
  exitNode: ExitNode;
};

/**
 * Enabled peers and whether they make the exit node highly available. A
 * click on the badge bubbles up to the row and expands its peers.
 */
export default function ExitNodeHighAvailabilityCell({
  exitNode,
}: Readonly<Props>) {
  const t = useTranslations();
  const permission = useExitNodePermissions();
  const { openExitNodeModal } = useExitNodes();
  const { activePeerCount, hasActivePeers, isHighlyAvailable } =
    getHighAvailability(exitNode);

  return (
    <div className={"flex gap-3 items-center"}>
      <FullTooltip
        interactive={false}
        content={
          <div className={"max-w-xs text-xs"}>
            {isHighlyAvailable ? (
              <>
                {t.rich("exitNode.haActiveSentence", {
                  state: (chunks) => (
                    <span className={"text-green-500 font-medium"}>
                      {chunks}
                    </span>
                  ),
                })}
                <div className={"inline-flex mt-2"}>
                  {t("exitNode.haActiveHint")}
                </div>
              </>
            ) : (
              <>
                {t.rich("exitNode.haInactiveSentence", {
                  state: (chunks) => (
                    <span className={"text-yellow-400 font-medium"}>
                      {chunks}
                    </span>
                  ),
                })}
                <div className={"inline-flex mt-2"}>
                  {t("exitNode.haInactiveHint")}
                </div>
              </>
            )}
          </div>
        }
      >
        {hasActivePeers && (
          <Badge
            variant={isHighlyAvailable ? "green" : "gray"}
            className={cn(
              "inline-flex gap-2  min-w-[110px] font-medium items-center justify-center min-h-[34px] cursor-pointer",
            )}
            useHover={true}
            data-testid={"exit-node-high-availability"}
          >
            <>
              <div
                className={cn(
                  "h-2 w-2 rounded-full",
                  isHighlyAvailable ? "bg-green-500" : "bg-yellow-400",
                )}
              ></div>
              {t("exitNode.peerCount", { count: activePeerCount })}
            </>
            <HelpCircle size={12} />
          </Badge>
        )}
      </FullTooltip>
      <Button
        size={"xs"}
        variant={"secondary"}
        className={"!px-3"}
        onClick={(e) => {
          e.stopPropagation();
          openExitNodeModal(exitNode, { tab: "peers", addPeer: true });
        }}
        disabled={!permission?.update}
        aria-label={t("exitNode.addPeerAria")}
      >
        <PlusCircle size={12} />
        {t("common.add")}
      </Button>
    </div>
  );
}
