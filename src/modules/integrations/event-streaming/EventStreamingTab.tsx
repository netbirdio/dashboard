import InlineLink from "@components/InlineLink";
import Paragraph from "@components/Paragraph";
import * as Tabs from "@radix-ui/react-tabs";
import useFetchApi from "@utils/api";
import { ExternalLinkIcon } from "lucide-react";
import React from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useIsLicensed } from "@/hooks/useIsLicensed";
import { EventStream } from "@/interfaces/EventStream";
import { LockedFeatureInfoCard } from "@/modules/billing/locked-feature/LockedFeatureInfoCard";
import EventStreamingProviders from "@/modules/integrations/event-streaming/EventStreamingProviders";

export default function EventStreamingTab() {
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
            </div>
          }
        />
      </div>
    </Tabs.Content>
  );
}
