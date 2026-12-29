import { cn } from "@utils/helpers";
import { ChevronDown, ChevronRightIcon } from "lucide-react";
import * as React from "react";
import { isL4Mode, ReverseProxy, ServiceMode } from "@/interfaces/ReverseProxy";
import ExternalLinkText from "@components/ExternalLinkText";
import CopyToClipboardText from "@components/CopyToClipboardText";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import ReverseProxyClusterCell from "@/modules/reverse-proxy/table/ReverseProxyClusterCell";
import ReverseProxyStatusCell from "@/modules/reverse-proxy/table/ReverseProxyStatusCell";

type Props = {
  reverseProxy?: ReverseProxy;
  domain?: string;
  enabled?: boolean;
  showChevron?: boolean;
  /** Truncate the domain at the available width instead of a fixed cell width. */
  fluid?: boolean;
};

export default function ReverseProxyNameCell({
  reverseProxy,
  domain,
  enabled,
  showChevron = true,
  fluid = false,
}: Readonly<Props>) {
  const displayDomain = domain ?? reverseProxy?.domain ?? "";
  const isL4 = reverseProxy?.mode && isL4Mode(reverseProxy.mode);
  const portSuffix =
    isL4 && reverseProxy?.listen_port ? `:${reverseProxy.listen_port}` : "";
  const isLinkable = !isL4 || reverseProxy?.mode === ServiceMode.TLS;
  const isEnabled = enabled ?? reverseProxy?.enabled ?? false;
  const hasExpandableTargets =
    (reverseProxy?.targets?.length ?? 0) > 0 && !isL4Mode(reverseProxy?.mode);

  const domainText = fluid ? (
    <TextWithTooltip
      text={`${displayDomain}${portSuffix}`}
      className={"font-medium"}
      fluid={true}
    />
  ) : (
    <span className="font-medium truncate">
      {displayDomain}
      {portSuffix}
    </span>
  );

  const domainNode = displayDomain ? (
    isLinkable ? (
      <ExternalLinkText
        href={`https://${displayDomain}${portSuffix}`}
        truncate={fluid}
      >
        {domainText}
      </ExternalLinkText>
    ) : (
      <CopyToClipboardText className={cn(fluid && "min-w-0")}>
        {fluid ? domainText : `${displayDomain}${portSuffix}`}
      </CopyToClipboardText>
    )
  ) : null;

  return (
    <div
      className={cn(
        "flex items-center",
        showChevron ? "gap-6" : "gap-2.5",
        fluid
          ? "min-w-0"
          : showChevron
          ? "min-w-[270px] max-w-[270px]"
          : "min-w-[200px]",
      )}
      data-name-cell
    >
      {showChevron && (
        <>
          <ChevronRightIcon
            size={20}
            className={cn(
              "group-data-[accordion=opened]/accordion:hidden text-nb-gray-400 shrink-0",
              !hasExpandableTargets && "cursor-default opacity-0",
            )}
          />
          <ChevronDown
            size={20}
            className={cn(
              "group-data-[accordion=closed]/accordion:hidden text-nb-gray-400 shrink-0",
              !hasExpandableTargets && "cursor-default opacity-0",
            )}
          />
        </>
      )}
      <div
        className={"gap-3 dark:text-neutral-300 text-neutral-500 min-w-0 flex"}
      >
        <div className={"flex flex-col min-w-0"}>
          <div
            className={cn(
              "font-medium flex gap-2 items-center justify-start",
              fluid && "min-w-0",
            )}
          >
            {domainNode}
          </div>
          {reverseProxy && (
            <div className={"text-nb-gray-400 font-light truncate"}>
              {reverseProxy.id ? (
                <ReverseProxyStatusCell
                  serviceId={reverseProxy.id}
                  meta={reverseProxy.meta}
                  enabled={reverseProxy.enabled}
                  isL4={isL4Mode(reverseProxy.mode)}
                  compact={true}
                  readyFallback={
                    <ReverseProxyClusterCell
                      reverseProxy={reverseProxy}
                      compact={true}
                    />
                  }
                />
              ) : (
                <ReverseProxyClusterCell
                  reverseProxy={reverseProxy}
                  compact={true}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
