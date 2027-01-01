"use client";

import Badge from "@components/Badge";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import { Globe, Server } from "lucide-react";
import React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { ReverseProxyDomain } from "@/interfaces/ReverseProxy";

type Props = {
  domain: ReverseProxyDomain;
};

export default function CustomDomainClusterCell({ domain }: Readonly<Props>) {
  const t = useTranslations();
  const hasCluster = !!domain.target_cluster;

  if (!hasCluster) {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="gray" className="font-normal">
          <Globe size={12} />
          {t("common.all")}
        </Badge>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 min-w-0">
      <Badge variant={"gray"} className={"font-normal min-w-0 max-w-full"}>
        <Server size={11} className={"text-nb-gray-400 shrink-0"} />
        <TextWithTooltip text={domain.target_cluster} fluid={true} />
      </Badge>
    </div>
  );
}
