"use client";

import { RestrictedAccess } from "@components/ui/RestrictedAccess";
import { VerticalTabs } from "@components/VerticalTabs";
import { isNetBirdCloud } from "@utils/netbird";
import {
  FileText,
  FingerprintIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import React, { useState } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useTranslations } from "@/i18n/LocaleProvider";
import PageContainer from "@/layouts/PageContainer";
import { useAccount } from "@/modules/account/useAccount";
import EDRTab from "@/modules/integrations/edr/EDRTab";
import EventStreamingTab from "@/modules/integrations/event-streaming/EventStreamingTab";
import IdentityProviderTab from "@/modules/integrations/idp-sync/IdentityProviderTab";
import SSOTab from "@/modules/integrations/sso/SSOTab";

export default function Integrations() {
  const t = useTranslations();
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
            {t("common.identityProviderSync")}
          </VerticalTabs.Trigger>

          {isNetBirdCloud() && (
            <VerticalTabs.Trigger value="sso">
              <KeyRoundIcon size={14} />
              {t("common.singleSignOn")}
            </VerticalTabs.Trigger>
          )}

          <VerticalTabs.Trigger
            value="event-streaming"
            onClick={() => setStreamingKey((k) => k + 1)}
          >
            <FileText size={14} />
            {t("common.eventStreaming")}
          </VerticalTabs.Trigger>
          <VerticalTabs.Trigger value="edr">
            <ShieldCheckIcon size={15} />
            {t("integrations.edrTabTitle")}
          </VerticalTabs.Trigger>
        </VerticalTabs.List>
        <RestrictedAccess
          page={t("common.integrations")}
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
