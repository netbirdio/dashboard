import CopyToClipboardText from "@components/CopyToClipboardText";
import TextWithTooltip from "@components/ui/TextWithTooltip";
import * as React from "react";
import { DNSRecord } from "@/interfaces/DNS";

type Props = {
  record: DNSRecord;
};

export const DNSRecordContentCell = ({ record }: Props) => {
  return (
    <div className="flex flex-col gap-0 text-nb-gray-300 dark:text-neutral-300 font-light font-mono min-w-0">
      <CopyToClipboardText className={"min-w-0"}>
        <TextWithTooltip
          text={record.content}
          className={"font-normal text-[0.82rem]"}
          fluid={true}
        />
      </CopyToClipboardText>
    </div>
  );
};
