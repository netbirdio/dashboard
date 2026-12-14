import CopyToClipboardText from "@components/CopyToClipboardText";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import React from "react";
import { NetworkResource } from "@/interfaces/Network";

type Props = {
  resource: NetworkResource;
};
export default function ResourceAddressCell({ resource }: Readonly<Props>) {
  return (
    <CopyToClipboardText
      message={`${resource.address} has been copied to your clipboard`}
      textToCopy={resource.address}
    >
      <div
        className={
          "font-mono dark:text-nb-gray-300 pt-1 flex gap-2 items-center text-[.82rem]"
        }
      >
        {/* Capped, so one long domain does not widen the column for every row. */}
        <TextWithTooltip text={resource.address} maxChars={24} />
      </div>
    </CopyToClipboardText>
  );
}
