import CopyToClipboardText from "@components/CopyToClipboardText";
import React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { NetworkResource } from "@/interfaces/Network";

type Props = {
  resource: NetworkResource;
};
export default function ResourceAddressCell({ resource }: Readonly<Props>) {
  const t = useTranslations();
  return (
    <CopyToClipboardText
      message={t("networks.resourceAddressCopied", {
        address: resource.address,
      })}
    >
      <div
        className={
          "font-mono dark:text-nb-gray-300 pt-1 flex gap-2 items-center text-[.82rem]"
        }
      >
        {resource.address}
      </div>
    </CopyToClipboardText>
  );
}
