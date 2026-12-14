import Badge from "@components/Badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@components/HoverCard";
import { ScrollArea } from "@components/ScrollArea";
import GroupBadge from "@components/ui/GroupBadge";
import PeerCountBadge from "@components/ui/PeerCountBadge";
import ResourceCountBadge from "@components/ui/ResourceCountBadge";
import { IconCirclePlus } from "@tabler/icons-react";
import { cn } from "@utils/helpers";
import { ArrowRightIcon, PencilLineIcon } from "lucide-react";
import * as React from "react";
import { useCallback, useLayoutEffect, useState } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useUsers } from "@/contexts/UsersProvider";
import { Group } from "@/interfaces/Group";
import EmptyRow from "@/modules/common-table-rows/EmptyRow";
import { HorizontalUsersStack } from "@/modules/users/HorizontalUsersStack";

type FitGroupCountInput = {
  badgeEnds: number[];
  available: number;
  overflowWidth: number;
  trailingWidth: number;
  badgeGap: number;
  trailingGap: number;
};

export function fitGroupCount({
  badgeEnds,
  available,
  overflowWidth,
  trailingWidth,
  badgeGap,
  trailingGap,
}: FitGroupCountInput): number {
  const total = badgeEnds.length;
  const trailing = trailingWidth > 0 ? trailingGap + trailingWidth : 0;
  for (let count = total; count > 0; count--) {
    const overflow = count < total ? badgeGap + overflowWidth : 0;
    if (badgeEnds[count - 1] + overflow + trailing <= available) return count;
  }
  return 0;
}

type Props = {
  groups: Group[];
  label?: string;
  description?: string;
  onClick?: () => void;
  className?: string;
  showResources?: boolean;
  redirectGroupTab?: string;
  showUsers?: boolean;
  disableRedirect?: boolean;
  trailing?: React.ReactNode;
  /**
   * Show only the number of groups ("3 Groups") instead of their badges,
   * and stop asking the table for the width the badges would need.
   * The hover card still lists every group.
   */
  summarize?: boolean;
};

export default function MultipleGroups({
  groups,
  label = "Assigned Groups",
  description = "Use groups to control what this peer can access",
  onClick,
  className,
  showResources = false,
  showUsers = false,
  redirectGroupTab,
  disableRedirect = false,
  trailing,
  summarize = false,
}: Readonly<Props>) {
  const { permission } = usePermissions();
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [cell, setCell] = useState<HTMLTableCellElement | null>(null);
  const [outsideCell, setOutsideCell] = useState(false);
  const rootRef = useCallback((element: HTMLDivElement | null) => {
    setRoot(element);
    if (!element) return;
    const td = element.closest("td");
    setCell(td);
    setOutsideCell(!td);
  }, []);
  const [badgesRow, setBadgesRow] = useState<HTMLDivElement | null>(null);
  const [overflowBadge, setOverflowBadge] = useState<HTMLSpanElement | null>(
    null,
  );
  const [trailingBox, setTrailingBox] = useState<HTMLDivElement | null>(null);
  const [fit, setFit] = useState({
    visibleCount: 0,
    visibleWidth: 0,
    wantedWidth: 0,
  });
  const visibleCount = summarize ? 0 : fit.visibleCount;
  const [pointerX, setPointerX] = useState<number | null>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const cardRef = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    setCardWidth(element.offsetWidth);
    const observer = new ResizeObserver(() =>
      setCardWidth(element.offsetWidth),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const rememberPointer = (event: React.PointerEvent<HTMLElement>) => {
    if (open) return;
    setPointerX(
      event.clientX - event.currentTarget.getBoundingClientRect().left,
    );
  };
  const orderedGroups = [...(groups ?? [])].sort((a, b) => {
    if (a.name === "All") return 1;
    if (b.name === "All") return -1;
    const aPeerCount = a.peers_count ?? 0;
    const bPeerCount = b.peers_count ?? 0;
    if (aPeerCount !== bPeerCount) return bPeerCount - aPeerCount;
    return a.name.localeCompare(b.name);
  });
  const groupOrder = orderedGroups
    .map((group) => group.id || group.name)
    .join(",");

  useLayoutEffect(() => {
    if (!root || !cell || !badgesRow || !overflowBadge) return;
    const update = () => {
      const cellBox = cell.getBoundingClientRect();
      const cellStyle = getComputedStyle(cell);
      const cellRight = cellBox.right - parseFloat(cellStyle.paddingRight);
      const rootLeft = root.getBoundingClientRect().left;
      const rowLeft = badgesRow.getBoundingClientRect().left;
      const badgeEnds = Array.from(badgesRow.children).map(
        (badge) => badge.getBoundingClientRect().right - rowLeft,
      );
      const trailingWidth = trailingBox?.getBoundingClientRect().width ?? 0;
      const count = fitGroupCount({
        badgeEnds,
        available: cellRight - rootLeft,
        overflowWidth: overflowBadge.getBoundingClientRect().width,
        trailingWidth,
        badgeGap: 8,
        trailingGap: 4,
      });
      const visibleWidth = count > 0 ? badgeEnds[count - 1] : 0;
      const wantedWidth = Math.ceil(
        rootLeft -
          cellBox.left +
          (badgeEnds.at(-1) ?? 0) +
          (trailingWidth > 0 ? 4 + trailingWidth : 0) +
          parseFloat(cellStyle.paddingRight),
      );
      setFit((previous) =>
        previous.visibleCount === count &&
        previous.visibleWidth === visibleWidth &&
        previous.wantedWidth === wantedWidth
          ? previous
          : { visibleCount: count, visibleWidth, wantedWidth },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(cell);
    observer.observe(badgesRow);
    observer.observe(overflowBadge);
    if (trailingBox) observer.observe(trailingBox);
    return () => observer.disconnect();
  }, [root, cell, badgesRow, overflowBadge, trailingBox, groupOrder]);

  if (!groups || groups?.length === 0) {
    if (!trailing) return <EmptyRow />;
    return (
      <Badge variant={"gray"} useHover={true} onClick={onClick}>
        <IconCirclePlus size={14} />
        Add Groups
      </Badge>
    );
  }

  const hoverClassName = permission.groups.update
    ? "group-hover:bg-gray-100 dark:group-hover:bg-nb-gray-800"
    : "";
  const badges = orderedGroups.map((group) => (
    <GroupBadge
      key={group?.id || group?.name}
      group={group}
      showNewBadge={true}
      className={hoverClassName}
    />
  ));
  const fits = !summarize && (outsideCell || orderedGroups.length === 1);
  const summary =
    orderedGroups.length === 1 ? "1 Group" : `${orderedGroups.length} Groups`;
  const hiddenCount = orderedGroups.length - visibleCount;
  const followPointer =
    pointerX !== null && (fits || visibleCount > 0) && cardWidth > 0;
  const overflowBadgeClassName = cn(
    "px-3 gap-2 whitespace-nowrap",
    hoverClassName,
  );

  return (
    <div className={"flex"}>
      <HoverCard
        openDelay={200}
        closeDelay={100}
        open={open}
        onOpenChange={setOpen}
      >
        {fits ? (
          <HoverCardTrigger onPointerEnter={rememberPointer}>
            <div
              className={cn("inline-flex items-center gap-1 z-0", className)}
              data-testid={"multiple-groups"}
              onClick={onClick}
            >
              <div className={"inline-flex items-center gap-2"}>{badges}</div>
              {trailing}
            </div>
          </HoverCardTrigger>
        ) : (
          <div
            ref={rootRef}
            className={cn("relative inline-flex z-0", className)}
            data-wanted-width={
              summarize ? undefined : fit.wantedWidth || undefined
            }
          >
            <div
              className={"invisible inline-flex items-center gap-1"}
              aria-hidden={true}
            >
              <Badge variant={"gray-ghost"} className={overflowBadgeClassName}>
                {summary}
              </Badge>
              {trailing}
            </div>
            <HoverCardTrigger asChild={true} onPointerEnter={rememberPointer}>
              <div
                className={
                  "absolute left-0 inset-y-0 w-max inline-flex items-center gap-1"
                }
                data-testid={"multiple-groups"}
                onClick={onClick}
              >
                <div className={"inline-flex items-center gap-2"}>
                  <div
                    className={cn(
                      "overflow-hidden",
                      visibleCount === 0 && "absolute invisible",
                    )}
                    style={{
                      width:
                        visibleCount === 0
                          ? 0
                          : hiddenCount > 0
                          ? fit.visibleWidth
                          : undefined,
                    }}
                    aria-hidden={visibleCount === 0}
                  >
                    <div
                      ref={setBadgesRow}
                      className={"inline-flex items-center gap-2 w-max"}
                    >
                      {badges.map((badge, index) => (
                        <div
                          key={badge.key}
                          className={cn(
                            "inline-flex",
                            index >= visibleCount && "invisible",
                          )}
                        >
                          {badge}
                        </div>
                      ))}
                    </div>
                  </div>
                  {visibleCount === 0 ? (
                    <Badge
                      variant={"gray-ghost"}
                      useHover={true}
                      className={overflowBadgeClassName}
                    >
                      {summary}
                    </Badge>
                  ) : (
                    hiddenCount > 0 && (
                      <Badge
                        variant={"gray-ghost"}
                        useHover={true}
                        className={overflowBadgeClassName}
                      >
                        + {hiddenCount}
                      </Badge>
                    )
                  )}
                </div>
                {trailing && (
                  <div ref={setTrailingBox} className={"inline-flex"}>
                    {trailing}
                  </div>
                )}
                <span
                  ref={setOverflowBadge}
                  className={"absolute invisible"}
                  aria-hidden={true}
                >
                  <Badge
                    variant={"gray-ghost"}
                    className={overflowBadgeClassName}
                  >
                    + {orderedGroups.length - 1}
                  </Badge>
                </span>
              </div>
            </HoverCardTrigger>
          </div>
        )}
        {orderedGroups && orderedGroups.length > 0 && (
          <HoverCardContent
            className={"p-0"}
            ref={cardRef}
            align={followPointer ? "start" : "center"}
            alignOffset={followPointer ? pointerX - cardWidth / 2 : 0}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={"text-sm font-medium text-left px-5 pt-3"}>
              {label}
            </div>
            <ScrollArea
              className={"overflow-y-auto flex flex-col px-5 pt-3"}
              style={{
                maxHeight:
                  "calc(var(--radix-hover-card-content-available-height) - 48px)",
              }}
            >
              <div className={"flex flex-col gap-2 items-start mb-2 last:pb-2"}>
                {orderedGroups.map((group) => {
                  return (
                    group && (
                      <div
                        key={group?.id || group?.name}
                        className={
                          "flex gap-2 items-center justify-between w-full"
                        }
                      >
                        <GroupBadge
                          group={group}
                          className={"py-0"}
                          textClassName={"py-1.5"}
                          showNewBadge={true}
                          redirectToGroupPage={!disableRedirect}
                          redirectGroupTab={redirectGroupTab}
                        ></GroupBadge>
                        <ArrowRightIcon size={14} />
                        {showResources ? (
                          <ResourceCountBadge
                            group={group}
                            disableRedirect={disableRedirect}
                          />
                        ) : showUsers ? (
                          <UserCountStack group={group} />
                        ) : (
                          <PeerCountBadge
                            group={group}
                            disableRedirect={disableRedirect}
                          />
                        )}
                      </div>
                    )
                  );
                })}
              </div>
            </ScrollArea>
          </HoverCardContent>
        )}
      </HoverCard>
    </div>
  );
}

export const TransparentEditIconButton = () => {
  return (
    <div
      className={
        "h-[34px] w-[34px] !p-0 opacity-0 group-hover:opacity-100 flex items-center justify-center text-nb-gray-400 hover:text-nb-gray-100"
      }
    >
      <PencilLineIcon size={16} />
    </div>
  );
};

export const UserCountStack = ({ group }: { group: Group }) => {
  const { users } = useUsers();
  const usersOfGroup =
    users?.filter((user) => user.auto_groups.includes(group.id as string)) ||
    [];
  return (
    <HorizontalUsersStack
      users={usersOfGroup}
      side={"right"}
      isAllGroup={group?.name === "All"}
    />
  );
};
