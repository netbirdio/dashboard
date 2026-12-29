import InlineLink from "@components/InlineLink";
import Paragraph from "@components/Paragraph";
import * as Tabs from "@radix-ui/react-tabs";
import useFetchApi from "@utils/api";
import { ExternalLinkIcon } from "lucide-react";
import React from "react";
import Skeleton from "react-loading-skeleton";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useIsLicensed } from "@/hooks/useIsLicensed";
import { EventStream } from "@/interfaces/EventStream";
import { useAccount } from "@/modules/account/useAccount";
import { LockedFeatureInfoCard } from "@/modules/billing/locked-feature/LockedFeatureInfoCard";
import { LockedFeatureOverlay } from "@/modules/billing/locked-feature/LockedFeatureOverlay";
import EventStreamingProviders from "@/modules/integrations/event-streaming/EventStreamingProviders";
import { UserEmailMappingSetting } from "@/modules/integrations/event-streaming/UserEmailMappingSetting";

export default function EventStreamingTab() {
  const account = useAccount();
  const { permission } = usePermissions();
  // Event Streaming is a licensed feature; skip the call on open-source.
  const { isLicensed } = useIsLicensed();
  const { data } = useFetchApi<EventStream[]>(
    "/integrations/event-streaming",
    false,
    false,
    permission.event_streaming.read && isLicensed,
  );

  return (
    <Tabs.Content value={"event-streaming"}>
      <div className={"p-default py-6"}>
        <EventStreamingProviders
          data={data}
          intro={
            <div>
              <h1>Event Streaming</h1>
              <Paragraph>
                Stream NetBird audit and traffic events to the third-party
                services you already use.
                <InlineLink
                  href={
                    "https://docs.netbird.io/how-to/activity-event-streaming"
                  }
                  target={"_blank"}
                >
                  Learn more
                  <ExternalLinkIcon size={12} />
                </InlineLink>
              </Paragraph>
              <LockedFeatureInfoCard
                featureText={"Event Streaming"}
                feature={"EVENT_STREAMING"}
              />
              {/* Account-wide, so it sits on the list and not inside a provider. */}
              <LockedFeatureOverlay feature={"EVENT_STREAMING"} opacity={100}>
                {account ? (
                  <UserEmailMappingSetting account={account} />
                ) : (
                  <Skeleton height={82} className={"mt-6"} />
                )}
              </LockedFeatureOverlay>
            </div>
          }
        />
      </div>
    </Tabs.Content>
  );
}
