import FullTooltip from "@components/FullTooltip";
import { cn } from "@utils/helpers";
import { AlertTriangle, Clock } from "lucide-react";
import * as React from "react";
import { PeerDisapprovalReason } from "@/cloud/edr/PeerDisapprovalReason";
import { useBypassedPeers } from "@/cloud/edr/useBypass";
import { Peer } from "@/interfaces/Peer";
import { useIntegrations } from "@/modules/integrations/edr/useIntegrations";

// Returns a ready-to-render issue icon for the peer, or null when the
// peer is healthy. We expose this as a hook (rather than a component
// that may return null) so callers can react to "has issue" before
// committing to a layout slot.
//
// The icon and colour encode severity; the tooltip carries the specific
// message.
//   yellow clock    → login expired (routine, the user re-authenticates)
//   yellow triangle → bypassed (admin override, watch it)
//   red triangle    → non-compliant or approval required (admin action)
//
// Priority: bypassed → non-compliant → approval_required → login_expired.
// Admin action wins over the routine re-authentication.
export const usePeerIssueIcon = (peer: Peer): React.ReactNode | null => {
  const { isAnyIntegrationEnabled, activeIntegrationName } = useIntegrations();
  const { isBypassed: checkBypassed } = useBypassedPeers();
  const isBypassed = peer.id ? checkBypassed(peer.id) : false;

  const ICON_SIZE = 18;

  if (isBypassed) {
    return (
      <FullTooltip
        interactive={false}
        content={
          <div className={"text-xs max-w-xs"}>
            This peer has compliance bypassed by an administrator. The bypass
            will be automatically removed when the device becomes compliant.
          </div>
        }
      >
        <AlertTriangle
          size={ICON_SIZE}
          className={"shrink-0 text-yellow-400 cursor-help"}
        />
      </FullTooltip>
    );
  }

  if (peer.approval_required) {
    if (isAnyIntegrationEnabled) {
      return (
        <FullTooltip
          contentClassName={"p-0 border-0"}
          content={
            <div className={"max-w-xs text-xs"}>
              <div
                className={cn(
                  "px-4 py-2.5 border border-nb-gray-920",
                  peer.disapproval_reason && "border-b-0",
                )}
              >
                This peer is not compliant with {activeIntegrationName} and
                cannot connect until compliance is restored or bypassed.
              </div>
              <PeerDisapprovalReason peer={peer} />
            </div>
          }
        >
          <AlertTriangle
            size={ICON_SIZE}
            className={"shrink-0 text-red-500 cursor-help"}
          />
        </FullTooltip>
      );
    }
    return (
      <FullTooltip
        interactive={false}
        content={
          <div className={"text-xs max-w-xs"}>
            This peer needs admin approval before it can connect. Approve it
            from the row&apos;s actions menu.
          </div>
        }
      >
        <AlertTriangle
          size={ICON_SIZE}
          className={"shrink-0 text-red-500 cursor-help"}
        />
      </FullTooltip>
    );
  }

  if (peer.login_expired) {
    return (
      <FullTooltip
        interactive={false}
        content={
          <div className={"text-xs max-w-xs"}>
            This peer&apos;s login has expired. Re-authenticate from the
            NetBird client on the device to bring it back online.
          </div>
        }
      >
        <Clock
          size={ICON_SIZE}
          className={"shrink-0 text-yellow-400 cursor-help"}
        />
      </FullTooltip>
    );
  }

  return null;
};
