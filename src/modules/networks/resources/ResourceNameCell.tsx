import DescriptionWithTooltip, {
  NameDescriptionStrut,
} from "@components/ui/DescriptionWithTooltip";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import { cn } from "@utils/helpers";
import { GlobeIcon, NetworkIcon, WorkflowIcon } from "lucide-react";
import React from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { NetworkResource } from "@/interfaces/Network";
import { useNetworksContext } from "@/modules/networks/NetworkProvider";

type Props = {
  resource: NetworkResource;
  inset?: boolean;
  fluid?: boolean;
};

export default function ResourceNameCell({
  resource,
  inset = false,
  fluid = false,
}: Readonly<Props>) {
  const { permission } = usePermissions();
  const { network, openResourceModal } = useNetworksContext();

  return (
    <button
      className={cn(
        "flex gap-4 items-center",
        inset && "py-2 pl-2 pr-4",
        fluid && "min-w-0 max-w-full",
      )}
      onClick={() => {
        if (!network || !permission.networks.update) return;
        openResourceModal(network, resource);
      }}
    >
      <div
        className={
          "flex items-center justify-center rounded-md h-[38px] w-[38px] shrink-0 bg-nb-gray-900"
        }
      >
        {resource.type === "host" && <WorkflowIcon size={15} />}
        {resource.type === "domain" && <GlobeIcon size={15} />}
        {resource.type === "subnet" && <NetworkIcon size={15} />}
      </div>
      <NameDescriptionStrut className={"-ml-4"} />
      <div
        className={cn(
          "flex flex-col gap-0 text-nb-gray-300 dark:text-neutral-300 font-light truncate text-left",
          fluid && "min-w-0",
        )}
      >
        <TextWithTooltip
          text={resource.name}
          maxChars={25}
          fluid={fluid}
          className={"font-normal"}
        />
        <DescriptionWithTooltip
          maxChars={25}
          fluid={fluid}
          className={cn("font-normal")}
          text={resource.description}
        />
      </div>
    </button>
  );
}
