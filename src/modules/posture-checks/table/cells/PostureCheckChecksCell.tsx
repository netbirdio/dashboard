import { CircleStackPill } from "@components/ui/CircleStackPill";
import { cn } from "@utils/helpers";
import {
  Disc3Icon,
  FileKey2Icon,
  FlagIcon,
  NetworkIcon,
  ServerCogIcon,
  UsbIcon,
} from "lucide-react";
import * as React from "react";
import NetBirdIcon from "@/assets/icons/NetBirdIcon";
import { PostureCheck } from "@/interfaces/PostureCheck";
import { CertificateTooltip } from "@/modules/posture-checks/checks/tooltips/CertificateTooltip";
import { GeoLocationTooltip } from "@/modules/posture-checks/checks/tooltips/GeoLocationTooltip";
import { NetBirdVersionTooltip } from "@/modules/posture-checks/checks/tooltips/NetBirdVersionTooltip";
import { OperatingSystemTooltip } from "@/modules/posture-checks/checks/tooltips/OperatingSystemTooltip";
import { PeerNetworkRangeTooltip } from "@/modules/posture-checks/checks/tooltips/PeerNetworkRangeTooltip";
import { ProcessTooltip } from "@/modules/posture-checks/checks/tooltips/ProcessTooltip";
import { SecurityKeyTooltip } from "@/modules/posture-checks/checks/tooltips/SecurityKeyTooltip";

type Props = {
  check: PostureCheck;
  children?: React.ReactNode;
  disableHover?: boolean;
  className?: string;
  onClick?: () => void;
};
export const PostureCheckChecksCell = ({
  check,
  children,
  disableHover = false,
  className,
  onClick,
}: Props) => {
  return (
    <CircleStackPill
      onClick={onClick}
      disableHover={disableHover}
      className={className}
      circles={
        <>
          {check.checks.nb_version_check && (
            <NetBirdVersionTooltip
              version={check.checks.nb_version_check.min_version}
            >
              <div
                className={cn(
                  "bg-gradient-to-tr from-netbird-200 to-netbird-100 h-8 w-8 rounded-full flex items-center justify-center relative z-[10] hover:scale-[1.1] transition-all",
                )}
              >
                <NetBirdIcon size={14} />
              </div>
            </NetBirdVersionTooltip>
          )}

          {check.checks.geo_location_check && (
            <GeoLocationTooltip check={check.checks.geo_location_check}>
              <div
                className={cn(
                  "bg-gradient-to-tr from-indigo-500 to-indigo-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[9] hover:scale-[1.1] transition-all",
                )}
              >
                <FlagIcon size={14} />
              </div>
            </GeoLocationTooltip>
          )}

          {check.checks.os_version_check && (
            <OperatingSystemTooltip check={check.checks.os_version_check}>
              <div
                className={cn(
                  "bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5] h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
                )}
              >
                <Disc3Icon size={14} />
              </div>
            </OperatingSystemTooltip>
          )}

          {check.checks.peer_network_range_check && (
            <PeerNetworkRangeTooltip
              check={check.checks.peer_network_range_check}
            >
              <div
                className={cn(
                  "bg-gradient-to-tr from-blue-500 to-blue-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
                )}
              >
                <NetworkIcon size={14} />
              </div>
            </PeerNetworkRangeTooltip>
          )}

          {check.checks.process_check && (
            <ProcessTooltip check={check.checks.process_check}>
              <div
                className={cn(
                  "bg-gradient-to-tr from-[#616E79] to-[#7C8994] dark:to-[#A3ADB5] h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
                )}
              >
                <ServerCogIcon size={14} />
              </div>
            </ProcessTooltip>
          )}

          {check.checks.certificate_check && (
            <CertificateTooltip check={check.checks.certificate_check}>
              <div
                className={cn(
                  "bg-gradient-to-tr from-purple-500 to-purple-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
                )}
              >
                <FileKey2Icon size={14} />
              </div>
            </CertificateTooltip>
          )}

          {check.checks.security_key_check && (
            <SecurityKeyTooltip check={check.checks.security_key_check}>
              <div
                className={cn(
                  "bg-gradient-to-tr from-emerald-500 to-emerald-400 h-8 w-8 rounded-full flex items-center justify-center relative z-[8] hover:scale-[1.1] transition-all",
                )}
              >
                <UsbIcon size={14} />
              </div>
            </SecurityKeyTooltip>
          )}
        </>
      }
    >
      {children}
    </CircleStackPill>
  );
};
