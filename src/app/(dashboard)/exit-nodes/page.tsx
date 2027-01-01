"use client";

import InlineLink from "@components/InlineLink";
import Paragraph from "@components/Paragraph";
import SkeletonTable from "@components/skeletons/SkeletonTable";
import { RestrictedAccess } from "@components/ui/RestrictedAccess";
import { usePortalElement } from "@hooks/usePortalElement";
import { useTranslations } from "@/i18n/LocaleProvider";
import { ExternalLinkIcon } from "lucide-react";
import React, { Suspense } from "react";
import PageContainer from "@/layouts/PageContainer";
import { EXIT_NODES_DOCS_URL } from "@/modules/exit-nodes/exitNodeHelpers";
import ExitNodesProvider from "@/modules/exit-nodes/ExitNodesProvider";
import ExitNodesTable from "@/modules/exit-nodes/table/ExitNodesTable";
import { useExitNodePermissions } from "@/modules/exit-nodes/useExitNodePermissions";

export default function ExitNodes() {
  const t = useTranslations();
  const permission = useExitNodePermissions();
  const { ref: headingRef, portalTarget } =
    usePortalElement<HTMLHeadingElement>();

  return (
    <PageContainer>
      <div className={"p-default py-6"}>
        <h1 ref={headingRef}>{t("exitNode.pageTitle")}</h1>
        <Paragraph>
          {t("exitNode.pageDescription")}{" "}
          <InlineLink
            href={EXIT_NODES_DOCS_URL}
            target={"_blank"}
            aria-label={t("exitNode.pageLearnMoreAria")}
          >
            {t("common.learnMore")}
            <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      <RestrictedAccess hasAccess={!!permission?.read}>
        <ExitNodesProvider>
          <Suspense fallback={<SkeletonTable />}>
            <ExitNodesTable headingTarget={portalTarget} />
          </Suspense>
        </ExitNodesProvider>
      </RestrictedAccess>
    </PageContainer>
  );
}
