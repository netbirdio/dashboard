"use client";

import { ToggleSwitch } from "@components/ToggleSwitch";
import { cn } from "@utils/helpers";
import { GripVertical } from "lucide-react";
import * as React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "@/i18n/LocaleProvider";

export type DraftColumn = { id: string; label: string; visible: boolean };

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** The slot a row dragged `offset` pixels from `from` lands in. */
export function targetIndex(
  from: number,
  offset: number,
  step: number,
  count: number,
): number {
  if (step <= 0) return from;
  return Math.min(count - 1, Math.max(0, from + Math.round(offset / step)));
}

/** How far a row that isn't dragged moves to make room for the one that is. */
export function slotOffset(
  index: number,
  from: number,
  to: number,
  step: number,
): number {
  if (from < to && index > from && index <= to) return -step;
  if (from > to && index >= to && index < from) return step;
  return 0;
}

type Drag = {
  from: number;
  to: number;
  offset: number;
  /** The distance between two rows. */
  step: number;
  /** The row is easing into its slot after the drop. */
  settling: boolean;
  /** The pointer that picked the row up; others are ignored. */
  pointerId: number;
};

const SETTLE_MS = 180;
const EASE = "cubic-bezier(0.2, 0, 0, 1)";

type DataTableColumnSettingsListProps = {
  columns: DraftColumn[];
  onChange: (columns: DraftColumn[]) => void;
  onDraggingChange?: (dragging: boolean) => void;
  className?: string;
};

/**
 * A sortable list of columns with a drag handle and a switch per row.
 * It moves rows with transforms of its own rather than framer's `Reorder`:
 * inside Radix's fixed-position menus, framer measures the rows wrong
 * and stacks them on the first one while one is dragged.
 */
export function DataTableColumnSettingsList({
  columns,
  onChange,
  onDraggingChange,
  className,
}: Readonly<DataTableColumnSettingsListProps>) {
  const [drag, setDrag] = useState<Drag | null>(null);
  // Set for a frame after a drop, so rows jump to their new place in the
  // DOM without animating back from the offsets they had while dragging.
  const [instant, setInstant] = useState(false);
  const startY = useRef(0);
  // A drop lands after the settle animation, by which time the columns may
  // have changed (a switch toggled meanwhile), so it moves the latest ones.
  const latestColumns = useRef(columns);
  useLayoutEffect(() => {
    latestColumns.current = columns;
  });
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Closing the menu (Reset does) drops a pending move rather than applying it later,
  // and ends a drag still in progress, so the menu can close again.
  useEffect(
    () => () => {
      clearTimeout(settleTimer.current);
      onDraggingChange?.(false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const visibleCount = columns.filter((c) => c.visible).length;

  const commit = (id: string, to: number) => {
    settleTimer.current = undefined;
    setInstant(true);
    setDrag(null);
    const current = latestColumns.current;
    const from = current.findIndex((c) => c.id === id);
    const target = Math.min(to, current.length - 1);
    if (from >= 0 && from !== target) {
      onChange(moveItem(current, from, target));
    }
    requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));
    onDraggingChange?.(false);
  };

  const onGripDown = (index: number, e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || drag) return;
    // The switch's side toggles; the rest of the row picks the column up.
    if ((e.target as Element).closest("[data-toggle-area]")) return;
    // A finger picks it up only by the handle, so swiping elsewhere scrolls.
    const onHandle = !!(e.target as Element).closest("[data-drag-handle]");
    if (e.pointerType !== "mouse" && !onHandle) return;
    e.preventDefault();
    const row = e.currentTarget;
    const next = row.nextElementSibling as HTMLElement | null;
    const previous = row.previousElementSibling as HTMLElement | null;
    let step = row.offsetHeight;
    if (next) step = next.offsetTop - row.offsetTop;
    else if (previous) step = row.offsetTop - previous.offsetTop;
    startY.current = e.clientY;
    row.setPointerCapture(e.pointerId);
    setDrag({
      from: index,
      to: index,
      offset: 0,
      step,
      settling: false,
      pointerId: e.pointerId,
    });
    onDraggingChange?.(true);
  };

  const onGripMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!drag || drag.settling || e.pointerId !== drag.pointerId) return;
    const { step } = drag;
    const min = -drag.from * step;
    const max = (columns.length - 1 - drag.from) * step;
    const offset = Math.min(max, Math.max(min, e.clientY - startY.current));
    const to = targetIndex(drag.from, offset, step, columns.length);
    setDrag({ ...drag, offset, to });
  };

  const onGripUp = (e: React.PointerEvent<HTMLElement>) => {
    // A row that keeps the pointer would take every later click in the menu.
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!drag || drag.settling || e.pointerId !== drag.pointerId) return;
    const { from, to } = drag;
    const id = columns[from].id;
    setDrag({ ...drag, offset: (to - from) * drag.step, settling: true });
    settleTimer.current = setTimeout(() => commit(id, to), SETTLE_MS);
  };

  const move = (index: number, by: number) => {
    // The pointer drag's indexes would point at other columns afterwards.
    if (drag) return;
    const to = index + by;
    if (to < 0 || to >= columns.length) return;
    onChange(moveItem(columns, index, to));
  };

  return (
    <ul className={cn("relative flex flex-col", className)}>
      {columns.map((column, index) => {
        const isDragged = drag?.from === index;
        let offset = 0;
        if (drag) {
          offset = isDragged
            ? drag.offset
            : slotOffset(index, drag.from, drag.to, drag.step);
        }
        const animate = !instant && (!isDragged || !!drag?.settling);
        return (
          <ColumnListItem
            key={column.id}
            column={column}
            dragged={isDragged}
            idle={!drag}
            style={{
              transform: offset ? `translateY(${offset}px)` : undefined,
              transition: animate
                ? `transform ${SETTLE_MS}ms ${EASE}, box-shadow ${SETTLE_MS}ms ${EASE}`
                : "none",
            }}
            // A table without any column shows nothing, so the last one stays.
            lastVisible={column.visible && visibleCount === 1}
            onGripDown={(e) => onGripDown(index, e)}
            onGripMove={onGripMove}
            onGripUp={onGripUp}
            onMove={(by) => move(index, by)}
            onToggle={(visible) =>
              onChange(
                columns.map((c) =>
                  c.id === column.id ? { ...c, visible } : c,
                ),
              )
            }
          />
        );
      })}
    </ul>
  );
}

type ColumnListItemProps = {
  column: DraftColumn;
  dragged: boolean;
  /** No row is being dragged, so hovering one may highlight it. */
  idle: boolean;
  style: React.CSSProperties;
  lastVisible: boolean;
  onGripDown: (e: React.PointerEvent<HTMLElement>) => void;
  onGripMove: (e: React.PointerEvent<HTMLElement>) => void;
  onGripUp: (e: React.PointerEvent<HTMLElement>) => void;
  onMove: (by: number) => void;
  onToggle: (visible: boolean) => void;
};

function ColumnListItem({
  column,
  dragged,
  idle,
  style,
  lastVisible,
  onGripDown,
  onGripMove,
  onGripUp,
  onMove,
  onToggle,
}: Readonly<ColumnListItemProps>) {
  const t = useTranslations();
  return (
    <li
      style={style}
      onPointerDown={onGripDown}
      onPointerMove={onGripMove}
      onPointerUp={onGripUp}
      onPointerCancel={onGripUp}
      className={cn(
        "group/row relative flex items-center gap-2 pl-1 pr-2 h-9 select-none rounded-md",
        // Opaque, so rows passing each other don't show through.
        "bg-white dark:bg-nb-gray-940",
        idle &&
          "cursor-grab hover:bg-neutral-100 dark:hover:bg-nb-gray-910 transition-colors",
        dragged &&
          "z-10 cursor-grabbing bg-neutral-50 dark:bg-nb-gray-910 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.3)]",
      )}
    >
      <button
        type={"button"}
        aria-label={t("tables.moveColumn", { column: column.label })}
        data-drag-handle
        className={cn(
          "shrink-0 rounded p-1 text-nb-gray-500 outline-none cursor-[inherit] touch-none",
          "focus-visible:ring-2 focus-visible:ring-netbird/50",
          (dragged || idle) && "group-hover/row:text-nb-gray-200",
          dragged && "text-nb-gray-200",
        )}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") {
            e.preventDefault();
            onMove(-1);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            onMove(1);
          }
        }}
      >
        <GripVertical size={15} />
      </button>
      <span
        className={cn(
          "grow truncate text-sm transition-colors",
          column.visible
            ? "text-nb-gray-800 dark:text-nb-gray-100"
            : "text-nb-gray-400 dark:text-nb-gray-500",
        )}
      >
        {column.label}
      </span>
      {/* A larger target than the switch: a near miss shouldn't start a drag. */}
      <div
        data-toggle-area
        className={cn(
          "self-stretch flex items-center pl-4 pr-2 -mr-2 rounded-r-md",
          lastVisible ? "cursor-not-allowed" : "cursor-pointer",
        )}
        // The switch stops its own click, so this only sees clicks beside it.
        onClick={() => !lastVisible && onToggle(!column.visible)}
      >
        <ToggleSwitch
          size={"small"}
          checked={column.visible}
          disabled={lastVisible}
          aria-label={t("tables.showColumn", { column: column.label })}
          onCheckedChange={onToggle}
          className={"shrink-0"}
        />
      </div>
    </li>
  );
}
