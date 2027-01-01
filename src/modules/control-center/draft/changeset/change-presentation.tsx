import { IconDirectionSign } from "@tabler/icons-react";
import { cn } from "@utils/helpers";
import {
  BotIcon,
  ChevronRightIcon,
  FolderGit2,
  Loader2,
  MonitorSmartphoneIcon,
  NetworkIcon,
  ServerIcon,
  ShieldIcon,
  SparklesIcon,
  SquareDotIcon,
  SquareMinusIcon,
  SquarePlusIcon,
  TriangleAlertIcon,
  UsersIcon,
  WaypointsIcon,
  WorkflowIcon,
} from "lucide-react";
import React from "react";
import { useTranslations } from "@/i18n/LocaleProvider";
import type { englishTranslations } from "@/i18n/translate";
import { AssistantIcon } from "@/assets/icons/AssistantIcon";
import {
  ChangeKind,
  DraftChange,
} from "@/modules/control-center/draft/DraftChangesetContext";

// Shared presentation for a change in the Review & Deploy list.

// Entity icon; the verb lives in the badge.
export const changeIcon = (change: DraftChange, size = 14) => {
  switch (change.type) {
    case "create-group":
    case "update-group":
    case "delete-group":
      return <FolderGit2 size={size} />;
    case "create-policy":
    case "update-policy":
    case "delete-policy":
      return <ShieldIcon size={size} />;
    case "create-network":
    case "update-network":
    case "delete-network":
      return <NetworkIcon size={size} />;
    case "create-resource":
    case "update-resource":
    case "delete-resource":
      return <WorkflowIcon size={size} />;
    case "create-router":
    case "update-router":
      return <WaypointsIcon size={size} />;
    case "create-provider":
    case "update-provider":
    case "delete-provider":
      return <SparklesIcon size={size} />;
    case "create-agent-policy":
    case "update-agent-policy":
    case "delete-agent-policy":
      return <ShieldIcon size={size} />;
    case "update-user-groups":
      return <UsersIcon size={size} />;
    case "create-exit-node":
    case "update-exit-node":
    case "delete-exit-node":
      return <IconDirectionSign size={size} />;
    case "install-peer":
      return change.kind === "agent" ? (
        <BotIcon size={size} />
      ) : change.kind === "user-device" ? (
        <MonitorSmartphoneIcon size={size} />
      ) : (
        // Server glyph reads heavier than the others, so shrink it.
        <ServerIcon size={size - 2} />
      );
  }
};

export const entityName = (change: DraftChange): string => {
  switch (change.type) {
    case "create-router":
    case "update-router":
      return (
        change.peerName ??
        change.groupName ??
        change.peerId ??
        change.groupId ??
        ""
      );
    default:
      return change.name;
  }
};

const KIND_BADGES: (
  t: typeof englishTranslations,
) => Record<
  ChangeKind,
  { label: string; icon: React.ReactNode; className: string }
> = (t) => ({
  add: {
    label: t("common.add"),
    icon: <SquarePlusIcon size={13} />,
    className: "bg-green-900/30 text-green-400 border border-green-500/20",
  },
  update: {
    label: t("controlCenter.modify"),
    icon: <SquareDotIcon size={13} />,
    className: "bg-yellow-900/30 text-yellow-400 border border-yellow-500/20",
  },
  remove: {
    label: t("common.delete"),
    icon: <SquareMinusIcon size={13} />,
    className: "bg-red-900/30 text-red-400 border border-red-500/20",
  },
  // Not an API call but a step the user performs; deploy leaves these pending.
  install: {
    label: t("controlCenter.install"),
    icon: <TriangleAlertIcon size={13} />,
    className: "bg-amber-900/30 text-amber-400 border border-amber-500/20",
  },
});

// A role=button span, not a <button>: it lives inside the accordion trigger.
export const IssueBadge = ({
  label,
  onClick,
  waiting,
}: {
  label: string;
  onClick?: () => void;
  waiting?: boolean;
}) => {
  const className = cn(
    "inline-flex items-center justify-center gap-1.5 text-[0.65rem] font-medium px-2 py-1 rounded shrink-0 [&>svg]:shrink-0",
    "bg-amber-900/30 text-amber-400 border border-amber-500/20",
    onClick &&
      "cursor-pointer hover:bg-amber-900/50 hover:text-amber-300 transition-colors",
  );
  const Leading = waiting ? (
    <Loader2 size={11} className={"animate-spin"} />
  ) : (
    <TriangleAlertIcon size={11} />
  );
  if (!onClick) {
    return (
      <span className={className}>
        {Leading}
        {label}
      </span>
    );
  }
  return (
    <span
      role={"button"}
      tabIndex={0}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
          onClick();
        }
      }}
      className={className}
    >
      {Leading}
      {label}
      <ChevronRightIcon size={12} className={"-mr-0.5 opacity-70"} />
    </span>
  );
};

export const KindBadge = ({ kind }: { kind: ChangeKind }) => {
  const t = useTranslations();
  const badge = KIND_BADGES(t)[kind];
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-1.5 text-[0.65rem] font-medium px-2 py-1 rounded shrink-0 [&>svg]:shrink-0",
        badge.className,
      )}
    >
      {badge.icon}
      {badge.label}
    </span>
  );
};

export const AssistantBadge = () => {
  const t = useTranslations();
  return (
    <span
      title={t("controlCenter.assistantBadgeTooltip")}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 text-[0.65rem] font-medium px-2 py-1 rounded shrink-0 [&>svg]:shrink-0",
        "bg-netbird-900/30 text-netbird-300 border border-netbird-500/20",
      )}
    >
      <AssistantIcon size={11} />
      {t("controlCenter.assistantBadgeLabel")}
    </span>
  );
};

export const DiffStat = ({
  additions,
  deletions,
}: {
  additions: number;
  deletions: number;
}) => {
  const total = additions + deletions;
  let green: number;
  let red: number;
  if (total <= 5) {
    green = additions;
    red = deletions;
  } else {
    green =
      additions === 0 ? 0 : Math.max(1, Math.round((additions / total) * 5));
    red =
      deletions === 0 ? 0 : Math.max(1, Math.round((deletions / total) * 5));
    while (green + red > 5) {
      if (green >= red) green--;
      else red--;
    }
  }
  const gray = Math.max(0, 5 - green - red);
  const blocks = [
    ...Array(green).fill("bg-green-500"),
    ...Array(red).fill("bg-red-500"),
    ...Array(gray).fill("bg-nb-gray-800"),
  ];

  return (
    <span className={"flex items-center gap-2 shrink-0"}>
      {additions > 0 && (
        <span className={"text-[0.7rem] font-medium text-green-400"}>
          +{additions}
        </span>
      )}
      {deletions > 0 && (
        <span className={"text-[0.7rem] font-medium text-red-400"}>
          −{deletions}
        </span>
      )}
      <span className={"flex items-center gap-[2px]"}>
        {blocks.map((c, i) => (
          <span key={i} className={cn("w-2 h-2 rounded-[1px]", c)} />
        ))}
      </span>
    </span>
  );
};
