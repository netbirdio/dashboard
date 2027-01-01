import Badge from "@components/Badge";
import FullTooltip from "@components/FullTooltip";
import { ScrollArea } from "@components/ScrollArea";
import { NetworkIcon } from "lucide-react";
import * as React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { PeerNetworkRangeCheck } from "@/interfaces/PostureCheck";

type Props = {
  check?: PeerNetworkRangeCheck;
  children?: React.ReactNode;
};
export const PeerNetworkRangeTooltip = ({ check, children }: Props) => {
  const t = useTranslations();
  return check ? (
    <FullTooltip
      className={"w-full"}
      interactive={true}
      contentClassName={"p-0"}
      content={
        <div
          className={
            "text-nb-gray-300 dark:text-neutral-300 text-sm max-w-xs flex flex-col gap-1"
          }
        >
          <div className={"px-4 pt-3"}>
            {t.rich(
              check.action === "allow"
                ? "postureChecks.networkRangesAllow"
                : "postureChecks.networkRangesBlock",
              {
                action: (chunks) => (
                  <span
                    className={
                      check.action === "allow"
                        ? "text-green-500 font-semibold"
                        : "text-red-500 font-semibold"
                    }
                  >
                    {chunks}
                  </span>
                ),
              },
            )}
          </div>

          <ScrollArea
            className={"max-h-[275px] overflow-y-auto flex flex-col px-4"}
          >
            <div className={"flex flex-col gap-1.5 mt-1 text-xs mb-3.5"}>
              {check.ranges.map((ipRange, index) => {
                return (
                  <Badge
                    variant={"gray"}
                    useHover={false}
                    key={index}
                    className={
                      "justify-start font-medium font-mono text-[11px]"
                    }
                  >
                    <NetworkIcon size={10} />
                    {ipRange}
                  </Badge>
                );
              })}
            </div>
          </ScrollArea>
        </div>
      }
    >
      {children}
    </FullTooltip>
  ) : (
    children
  );
};
