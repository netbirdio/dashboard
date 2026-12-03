import DescriptionWithTooltip from "@components/ui/DescriptionWithTooltip";
import { cn } from "@utils/helpers";
import React from "react";
import { NameserverGroup } from "@/interfaces/Nameserver";
import ActiveInactiveRow from "@/modules/common-table-rows/ActiveInactiveRow";

type Props = {
  ns: NameserverGroup;
  /** Truncate the name at the available width instead of a fixed cell width. */
  fluid?: boolean;
};
export default function NameserverNameCell({ ns, fluid = false }: Props) {
  return (
    <div
      className={cn("flex", fluid ? "min-w-0" : "min-w-[270px] max-w-[270px]")}
    >
      <div
        className={cn(
          "flex items-center gap-2 text-nb-gray-300 dark:text-neutral-300 hover:text-nb-gray-100 dark:hover:text-neutral-100 transition-all hover:bg-nb-gray-800/60 py-2 px-3 rounded-md cursor-pointer",
          fluid && "min-w-0",
        )}
        data-testid="nameserver-name-cell"
      >
        <ActiveInactiveRow
          active={ns.enabled}
          inactiveDot={"gray"}
          text={ns.name}
          fluid={fluid}
        >
          <DescriptionWithTooltip
            className={"mt-1"}
            text={ns.description}
            fluid={fluid}
          />
        </ActiveInactiveRow>
      </div>
    </div>
  );
}
