import Badge from "@components/Badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@components/HoverCard";
import { ScrollArea } from "@components/ScrollArea";
import { fitGroupCount } from "@components/ui/fitGroupCount";
import GroupBadge from "@components/ui/GroupBadge";
import PeerCountBadge from "@components/ui/PeerCountBadge";
import ResourceCountBadge from "@components/ui/ResourceCountBadge";
import { cn } from "@utils/helpers";
import { ArrowRightIcon, PencilLineIcon } from "lucide-react";
import * as React from "react";
import { useCallback, useLayoutEffect, useState } from "react";
import { usePermissions } from "@/contexts/PermissionsProvider";
import { useUsers } from "@/contexts/UsersProvider";
import { Group } from "@/interfaces/Group";
import EmptyRow from "@/modules/common-table-rows/EmptyRow";
import { HorizontalUsersStack } from "@/modules/users/HorizontalUsersStack";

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
  /** Shown after the groups, e.g. an edit button, and counted in the width they need. */
  trailing?: React.ReactNode;
};

/**
 * Shows every group when they fit in the table cell, otherwise "N Groups".
 * The hover card lists them all either way.
 */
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
}: Readonly<Props>) {
  const { permission } = usePermissions();
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [cell, setCell] = useState<HTMLTableCellElement | null>(null);
  // Outside a table cell there is no column width to fit into.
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
  // How many groups are shown in front of "+N", 0 shows "N Groups",
  // and how wide they are together.
  const [fit, setFit] = useState({ visibleCount: 0, visibleWidth: 0 });
  const { visibleCount } = fit;

  useLayoutEffect(() => {
    if (!root || !cell || !badgesRow || !overflowBadge) return;
    const update = () => {
      const cellRight =
        cell.getBoundingClientRect().right -
        parseFloat(getComputedStyle(cell).paddingRight);
      const rowLeft = badgesRow.getBoundingClientRect().left;
      const badgeEnds = Array.from(badgesRow.children).map(
        (badge) => badge.getBoundingClientRect().right - rowLeft,
      );
      const count = fitGroupCount({
        badgeEnds,
        available: cellRight - root.getBoundingClientRect().left,
        overflowWidth: overflowBadge.getBoundingClientRect().width,
        trailingWidth: trailingBox?.getBoundingClientRect().width ?? 0,
        badgeGap: 8,
        trailingGap: 4,
      });
      setFit((previous) => {
        const visibleWidth = count > 0 ? badgeEnds[count - 1] : 0;
        return previous.visibleCount === count &&
          previous.visibleWidth === visibleWidth
          ? previous
          : { visibleCount: count, visibleWidth };
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(cell);
    observer.observe(badgesRow);
    observer.observe(overflowBadge);
    if (trailingBox) observer.observe(trailingBox);
    return () => observer.disconnect();
  }, [root, cell, badgesRow, overflowBadge, trailingBox]);

  if (!groups || groups?.length === 0) return <EmptyRow />;
  const orderedGroups = [...groups].sort((a, b) => {
    if (a.name === "All") return 1;
    if (b.name === "All") return -1;
    const aPeerCount = a.peers_count ?? 0;
    const bPeerCount = b.peers_count ?? 0;
    if (aPeerCount !== bPeerCount) return bPeerCount - aPeerCount;
    return a.name.localeCompare(b.name);
  });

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
  const fits = outsideCell || orderedGroups.length === 1;
  const hiddenCount = orderedGroups.length - visibleCount;
  const overflowBadgeClassName = cn(
    "px-3 gap-2 whitespace-nowrap",
    hoverClassName,
  );

  return (
    <div className={"flex"}>
      <HoverCard openDelay={200} closeDelay={100}>
        {fits ? (
          <HoverCardTrigger>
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
          >
            {/* Only this copy of the summary is in the layout, so the column
                is sized for it and never grows to fit the groups. */}
            <div
              className={"invisible inline-flex items-center gap-1"}
              aria-hidden={true}
            >
              <Badge variant={"gray-ghost"} className={overflowBadgeClassName}>
                {orderedGroups.length} Groups
              </Badge>
              {trailing}
            </div>
            {/* What is shown lies over the cell: as many groups as fit in the
                column, then "+N", or the summary when none fit. It is the
                hover card's trigger, so the card opens above it. */}
            <HoverCardTrigger asChild={true}>
              <div
                className={
                  "absolute left-0 inset-y-0 w-max inline-flex items-center gap-1"
                }
                data-testid={"multiple-groups"}
                onClick={onClick}
              >
                <div className={"inline-flex items-center gap-2"}>
                  {/* The groups that don't fit are cut off, not removed,
                      so their widths can still be measured. */}
                  <div
                    className={cn(
                      "overflow-hidden",
                      visibleCount === 0 && "absolute invisible",
                    )}
                    style={{
                      width:
                        visibleCount > 0 && hiddenCount > 0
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
                      {orderedGroups.length} Groups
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
                {/* Measures "+N" at its widest, for the most groups it can stand for. */}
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
            onClick={(e) => e.stopPropagation()}
          >
            <div className={"text-sm font-medium text-left px-5 pt-3"}>
              {label}
            </div>
            <ScrollArea
              className={"overflow-y-auto flex flex-col px-5 pt-3"}
              style={{
                // As tall as the room above or below the trigger allows,
                // less the heading and a gap to the window edge.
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
