import FullTooltip from "@components/FullTooltip";
import * as React from "react";
import { SecurityKeyCheck } from "@/interfaces/PostureCheck";

type Props = {
  check?: SecurityKeyCheck;
  children?: React.ReactNode;
};
export const SecurityKeyTooltip = ({ check, children }: Props) => {
  return check ? (
    <FullTooltip
      className={"w-full"}
      interactive={false}
      content={
        <div className={"text-neutral-300 text-sm max-w-xs"}>
          <span className={"text-green-500 font-semibold"}>Allow only</span>{" "}
          peers with an approved FIDO2 security key of their user plugged in
        </div>
      }
    >
      {children}
    </FullTooltip>
  ) : (
    children
  );
};
