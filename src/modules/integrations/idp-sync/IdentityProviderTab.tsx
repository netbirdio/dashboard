import { Callout } from "@components/Callout";
import InlineLink from "@components/InlineLink";
import Paragraph from "@components/Paragraph";
import { SkeletonIntegration } from "@components/skeletons/SkeletonIntegration";
import * as Tabs from "@radix-ui/react-tabs";
import { isNetBirdCloud } from "@utils/netbird";
import { ExternalLinkIcon } from "lucide-react";
import React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { useAccount } from "@/modules/account/useAccount";
import { LockedFeatureInfoCard } from "@/modules/billing/locked-feature/LockedFeatureInfoCard";
import { LockedFeatureOverlay } from "@/modules/billing/locked-feature/LockedFeatureOverlay";
import { AzureAD } from "@/modules/integrations/idp-sync/azure-ad/AzureAD";
import { EntraSCIM } from "@/modules/integrations/idp-sync/entra-scim/EntraSCIM";
import { GenericSCIM } from "@/modules/integrations/idp-sync/generic-scim/GenericSCIM";
import { GoogleWorkspace } from "@/modules/integrations/idp-sync/google-workspace/GoogleWorkspace";
import { Jumpcloud } from "@/modules/integrations/idp-sync/jumpcloud/Jumpcloud";
import { Okta } from "@/modules/integrations/idp-sync/okta-scim/Okta";
import { useIntegrations } from "@/modules/integrations/idp-sync/useIntegrations";

export default function IdentityProviderTab() {
  const t = useTranslations();
  const account = useAccount();

  useIntegrations();

  return (
    <Tabs.Content value={"identity-provider"}>
      <div className={"p-default py-6"}>
        <h1>{t("common.identityProviderSync")}</h1>
        <Paragraph>{t("integrations.idpTabDescription")}</Paragraph>
        <Paragraph>
          <InlineLink
            href={"https://docs.netbird.io/how-to/idp-sync"}
            target={"_blank"}
          >
            {t("common.learnMore")}
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>

        <LockedFeatureInfoCard
          featureText={t("integrations.idpTabTitle")}
          feature={"IDP_SYNC"}
        />

        <LockedFeatureOverlay feature={"IDP_SYNC"} opacity={100}>
          <div
            className={
              "gap-6 mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr"
            }
          >
            {!account ? (
              <>
                <SkeletonIntegration loadingHeight={196} />
                <SkeletonIntegration loadingHeight={196} />
                <SkeletonIntegration loadingHeight={196} />
                <SkeletonIntegration loadingHeight={196} />
              </>
            ) : (
              <>
                <GoogleWorkspace />
                <AzureAD />
                <EntraSCIM />
                <Okta />
                <Jumpcloud />
                <GenericSCIM />
              </>
            )}
          </div>
          {isNetBirdCloud() && (
            <Callout variant={"info"} className={"max-w-lg mt-6"}>
              {t.rich("integrations.idpKeycloakCallout", {
                docs: (chunks) => (
                  <InlineLink
                    href={"https://docs.netbird.io/manage/team/idp-sync"}
                    target={"_blank"}
                    className={"inline !text-netbird-500 font-medium"}
                  >
                    {chunks}
                  </InlineLink>
                ),
              })}
            </Callout>
          )}
        </LockedFeatureOverlay>
      </div>
    </Tabs.Content>
  );
}
