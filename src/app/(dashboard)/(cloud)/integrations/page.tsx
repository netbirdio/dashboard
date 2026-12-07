"use client";

import { RestrictedAccess } from "@components/ui/RestrictedAccess";
import { VerticalTabs } from "@components/VerticalTabs";
import {
  FileText,
  FingerprintIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import React, { useState } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import PageContainer from "@/layouts/PageContainer";
import { useAccount } from "@/modules/account/useAccount";
import EDRTab from "@/modules/integrations/edr/EDRTab";
import EventStreamingTab from "@/modules/integrations/event-streaming/EventStreamingTab";
import IdentityProviderTab from "@/modules/integrations/idp-sync/IdentityProviderTab";
import SSOTab from "@/modules/integrations/sso/SSOTab";
import { isNetBirdCloud } from "@utils/netbird";

export default function Integrations() {
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");
  const [tab, setTab] = useState(currentTab || "identity-provider");
  // Bumped on every click of the Event Streaming tab, so a click while a
  // provider is open goes back to the provider list.
  const [streamingKey, setStreamingKey] = useState(0);
  const account = useAccount();
  const { permission } = usePermissions();

  return (
    <PageContainer>
      <VerticalTabs value={tab} onChange={setTab}>
        <VerticalTabs.List>
          <VerticalTabs.Trigger value="identity-provider">
            <FingerprintIcon size={14} />
            Identity Provider Sync
          </VerticalTabs.Trigger>

          {isNetBirdCloud() && (
            <VerticalTabs.Trigger value="sso">
              <KeyRoundIcon size={14} />
              Single Sign-On
            </VerticalTabs.Trigger>
          )}

          <VerticalTabs.Trigger
            value="event-streaming"
            onClick={() => setStreamingKey((k) => k + 1)}
          >
            <FileText size={14} />
            Event Streaming
          </VerticalTabs.Trigger>
          <VerticalTabs.Trigger value="edr">
            <ShieldCheckIcon size={15} />
            MDM & EDR
          </VerticalTabs.Trigger>
        </VerticalTabs.List>
        <RestrictedAccess
          page={"Integrations"}
          hasAccess={
            permission?.edr?.read ||
            permission?.idp?.read ||
            permission?.event_streaming?.read ||
            (!isNetBirdCloud() && (permission?.settings?.read ?? false))
          }
        >
          <div className={"w-full"}>
            <IdentityProviderTab />
            <SSOTab />
            <EventStreamingTab key={streamingKey} />
            {account && <EDRTab account={account} />}
          </div>
        </RestrictedAccess>
      </VerticalTabs>
    </PageContainer>
  );
}
