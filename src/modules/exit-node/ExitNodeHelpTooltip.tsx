import FullTooltip from "@components/FullTooltip";
import InlineLink from "@components/InlineLink";
import { ExternalLinkIcon } from "lucide-react";
import * as React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";

type Props = {
  children: React.ReactNode;
  hoverButton?: boolean;
};
export const ExitNodeHelpTooltip = ({
  children,
  hoverButton = false,
}: Props) => {
  const t = useTranslations();
  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <FullTooltip
        hoverButton={hoverButton}
        content={
          <div className={"text-xs max-w-xs"}>
            {t("routes.exitNodeTooltip")}
            <div className={"mt-2"}>
              {t("common.learnMoreAbout")}{" "}
              <InlineLink
                href={
                  "https://docs.netbird.io/how-to/configuring-default-routes-for-internet-traffic"
                }
                target={"_blank"}
                className={"mr-1"}
              >
                {t("routes.exitNodes")}
                <ExternalLinkIcon size={10} />
              </InlineLink>
              {t("exitNode.inOurDocumentation")}
            </div>
          </div>
        }
      >
        {children}
      </FullTooltip>
    </div>
  );
};
