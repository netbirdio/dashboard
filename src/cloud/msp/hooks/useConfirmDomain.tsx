import * as React from "react";
import { useDialog } from "@/contexts/DialogProvider";

type Options = {
  domain: string;
  before: string;
  after: string;
  confirmText: string;
};

/** Asks whether a domain is correct that can't be changed once it is saved. */
export const useConfirmDomain = () => {
  const { confirm } = useDialog();

  return ({ domain, before, after, confirmText }: Options) =>
    confirm({
      title: "Is this domain correct?",
      description: (
        <span>
          {before}{" "}
          <span className={"font-medium text-nb-gray-100 break-words"}>
            {domain}
          </span>
          . {after}
        </span>
      ),
      confirmText,
      cancelText: "Go Back",
      type: "warning",
      maxWidthClass: "max-w-[480px]",
    });
};
