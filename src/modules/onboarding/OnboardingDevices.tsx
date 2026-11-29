import { DeviceCard } from "@components/DeviceCard";
import { cn } from "@utils/helpers";
import { ShieldCheckIcon, ShieldXIcon } from "lucide-react";
import * as React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import { NetworkResource } from "@/interfaces/Network";
import type { Peer } from "@/interfaces/Peer";
import { Intent } from "@/modules/onboarding/Onboarding";

type Props = {
  intent?: Intent;
  resource?: NetworkResource;
  firstDevice?: Peer;
  secondDevice?: Peer;
  firstRoutingPeer?: Peer;
  enabled?: boolean;
};

export const OnboardingDevices = ({
  intent,
  resource,
  firstDevice,
  secondDevice,
  firstRoutingPeer,
  enabled = false,
}: Props) => {
  const t = useTranslations();
  return intent === Intent.P2P ? (
    <div
      className={cn(
        "flex h-full flex-col items-center justify-center text-center text-nb-gray-300 py-8 w-full relative",
        !firstDevice && !secondDevice ? "gap-y-8" : "gap-y-2",
      )}
    >
      <DeviceCard device={firstDevice} />
      {firstDevice && secondDevice && (
        <div
          className={cn(
            "h-[70px] w-[2px] rounded-full border-l border-dashed border-green-400 relative",
            !enabled && "border-nb-gray-600",
          )}
        ></div>
      )}

      {firstDevice && secondDevice && (
        <div
          className={
            "absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 bg-nb-gray-940 p-2 "
          }
        >
          {enabled ? (
            <ShieldCheckIcon size={16} className={"text-green-500"} />
          ) : (
            <ShieldXIcon size={16} className={"text-red-500"} />
          )}
        </div>
      )}

      <DeviceCard device={secondDevice} />
      {(!firstDevice || !secondDevice) && (
        <WaitingForDevice
          text={
            !firstDevice
              ? t("onboarding.waitingForYourFirstDeviceToConnect")
              : t("onboarding.waitingForYourSecondDeviceToConnect")
          }
        />
      )}
    </div>
  ) : (
    <div
      className={cn(
        "flex h-full flex-col items-center justify-center text-center text-nb-gray-300 w-full",
        "gap-y-2",
        firstRoutingPeer && "h-full",
      )}
    >
      {firstRoutingPeer && resource && (
        <span className={"text-xs text-nb-gray-500"}>
          {t("onboarding.network")}
        </span>
      )}

      <div
        className={cn(
          "flex flex-col items-center justify-center gap-y-1",
          resource &&
            firstRoutingPeer &&
            "border px-4 py-5 bg-nb-gray-940 border-nb-gray-900  rounded-lg border-dashed",
        )}
      >
        <DeviceCard resource={resource} />
        {resource && (
          <Line
            className={cn(
              firstRoutingPeer && firstDevice && enabled
                ? "bg-green-400 animate-bg-scroll-faster"
                : "bg-nb-gray-600",
            )}
            height={"30px"}
            config={["4px", "4px", "8px", "7.5px"]}
          />
        )}
        <DeviceCard device={firstRoutingPeer} />
      </div>

      <div className={"flex flex-col items-center justify-center relative"}>
        {firstRoutingPeer && (
          <Line
            className={cn(
              firstRoutingPeer && firstDevice && enabled
                ? "bg-green-400 animate-bg-scroll"
                : "bg-nb-gray-600",
            )}
            height={firstDevice && firstRoutingPeer ? "65px" : "25px"}
          />
        )}
        <DeviceCard device={firstDevice} />
        {(!firstDevice || !firstRoutingPeer) && (
          <WaitingForDevice
            text={
              !firstRoutingPeer
                ? t("onboarding.waitingForYourRoutingPeerToConnect")
                : t("onboarding.waitingForYourOwnDeviceToConnect")
            }
          />
        )}
        {firstDevice && firstRoutingPeer && (
          <div
            className={
              "absolute top-0 left-1/2 -translate-x-1/2 bg-nb-gray-940 p-1 mt-[20px]"
            }
          >
            {enabled ? (
              <ShieldCheckIcon size={16} className={"text-green-500"} />
            ) : (
              <ShieldXIcon size={16} className={"text-red-500"} />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const WaitingForDevice = ({ text }: { text: string }) => {
  const t = useTranslations();
  return (
    <div className={"flex flex-col items-center justify-center mt-3"}>
      <div className="relative h-10 w-10 mt-4">
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-10 w-10 rounded-full bg-netbird/10 border border-netbird/60 animate-slow-ping "></div>
        </div>
        <div className="absolute top-1/2 left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-netbird z-10" />
      </div>
      <div className="text-sm font-light animate-slow-pulse mt-6">
        {text ?? t("onboarding.waitingForYourFirstDeviceToConnect")}
      </div>
    </div>
  );
};

// `bg` paints the gaps between dashes, so it must match the surface the line
// sits on (the bg-nb-gray-940 cards above) in both themes.
const Line = ({
  className,
  height = "100%",
  bg = "rgb(var(--nb-gray-940))",
  config = ["2px", "3px", "6px", "8.2px"],
}: {
  className?: string;
  height?: string;
  bg?: string;
  config?: string[];
}) => {
  return (
    <div
      className={cn(
        className,
        "w-[1px] overflow-hidden relative -left-[0.5px]",
      )}
      style={{
        height: height,
      }}
    >
      <div
        className={cn("absolute inset-0 w-full", className)}
        style={{
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0%, transparent ${config?.[0]}, ${bg} ${config?.[1]}, ${bg} ${config?.[2]})`,
          backgroundSize: `100% ${config?.[3]}`,
        }}
      />
    </div>
  );
};
