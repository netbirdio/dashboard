import DescriptionWithTooltip from "@components/ui/DescriptionWithTooltip";
import GroupBadge from "@components/ui/GroupBadge";
import PeerCountBadge from "@components/ui/PeerCountBadge";
import { ArrowRightIcon } from "lucide-react";
import * as React from "react";
import { useMemo } from "react";
import { useGroups } from "@/contexts/GroupsProvider";
import { usePeers } from "@/contexts/PeersProvider";
import { Route } from "@/interfaces/Route";
import ActiveInactiveRow from "@/modules/common-table-rows/ActiveInactiveRow";

type Props = {
  route: Route;
};
export default function RoutePeerCell({ route }: Props) {
  const { peers } = usePeers();
  const { groups } = useGroups();

  const peer = useMemo(() => {
    return peers?.find((p) => p.id === route.peer);
  }, [peers, route.peer]);

  const group = useMemo(() => {
    return groups?.find((g) => {
      if (route.peer_groups && route.peer_groups.length > 0) {
        return g.id === route.peer_groups[0];
      } else {
        return false;
      }
    });
  }, [groups, route.peer_groups]);

  return (
    <div className={"flex items-center gap-2 min-w-0"}>
      {peer && (
        <ActiveInactiveRow
          active={peer.connected}
          inactiveDot={"gray"}
          text={peer.name}
          fluid={true}
        >
          <DescriptionWithTooltip
            className={"mt-1"}
            text={route.description}
            fluid={true}
          />
        </ActiveInactiveRow>
      )}

      {group && (
        <>
          <GroupBadge
            group={group}
            redirectToGroupPage={true}
            redirectGroupTab={"peers"}
            className={"min-w-0"}
          />
          <ArrowRightIcon size={14} className={"shrink-0"} />
          <PeerCountBadge group={group} className={"shrink-0"} />
        </>
      )}
    </div>
  );
}
