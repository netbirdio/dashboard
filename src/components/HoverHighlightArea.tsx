"use client";

import { cn } from "@utils/helpers";
import React, { useEffect, useMemo } from "react";

type HoverHighlight = {
  hoveredId: string | undefined;
  onHover: (id: string, item: HTMLElement) => void;
  /** The item is gone, e.g. its section closed: drop the highlight if it is on it. */
  onRemove: (id: string) => void;
};

const HoverHighlightContext = React.createContext<HoverHighlight | null>(null);

type Highlight = {
  id: string | undefined;
  top: number;
  left: number;
  width: number;
  height: number;
  slide: boolean;
  /** Which side of the `data-hover-break` element the item is on. */
  afterBreak: boolean;
};

type Props = React.HTMLAttributes<HTMLDivElement> & {
  /** Look of the highlight: colour, radius and, with `axis="y"`, its horizontal inset. */
  highlightClassName: string;
  /**
   * `y` follows the item's top and height only and takes its horizontal extent
   * from `highlightClassName`, for a column whose width animates.
   * `both` follows the item's whole box, for items that can also sit in a row.
   */
  axis?: "y" | "both";
};

/**
 * Wraps a list of items and draws one hover highlight for all of them.
 * It slides from item to item and stays put while the pointer crosses
 * the gaps between them, instead of blinking off and on for each item.
 * It appears and disappears without a fade.
 * An element marked `data-hover-break` splits the items into separate lists.
 * Items join with `useHoverHighlightItem`.
 */
export function HoverHighlightArea({
  highlightClassName,
  axis = "both",
  ...props
}: Readonly<Props>) {
  const area = React.useRef<HTMLDivElement>(null);
  const [highlight, setHighlight] = React.useState<Highlight>({
    id: undefined,
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    slide: false,
    afterBreak: false,
  });

  const onHover = React.useCallback((id: string, item: HTMLElement) => {
    // Touch fires a hover on tap, where the highlight would stick.
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      return;
    if (!area.current) return;
    const box = item.getBoundingClientRect();
    const origin = area.current.getBoundingClientRect();
    const gap = area.current.querySelector("[data-hover-break]");
    const afterBreak =
      !!gap &&
      !!(gap.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING);
    setHighlight((previous) => ({
      id,
      top: box.top - origin.top,
      left: box.left - origin.left,
      width: box.width,
      height: box.height,
      // Slides only between items: when the pointer enters the area,
      // the highlight appears at that item instead of travelling to it.
      // The lists on either side of a break are separate as well.
      slide: previous.id !== undefined && previous.afterBreak === afterBreak,
      afterBreak,
    }));
  }, []);

  const clear = React.useCallback(
    () =>
      setHighlight((previous) =>
        previous.id === undefined ? previous : { ...previous, id: undefined },
      ),
    [],
  );

  const onRemove = React.useCallback(
    (id: string) =>
      setHighlight((previous) =>
        previous.id === id ? { ...previous, id: undefined } : previous,
      ),
    [],
  );

  const hoveredId = highlight.id;
  const hover = useMemo(
    () => ({ hoveredId, onHover, onRemove }),
    [hoveredId, onHover, onRemove],
  );

  return (
    <div
      {...props}
      ref={area}
      className={cn("relative isolate", props.className)}
      onMouseLeave={clear}
      onMouseOver={(e) => {
        const target = e.target as Element;
        // Gaps keep the highlight, but another control does not:
        // a section heading can close the list the highlight sits in.
        const control = target.closest("button, a");
        const onOtherControl =
          !!control && !control.hasAttribute("data-hover-item");
        if (onOtherControl || target.closest("[data-hover-break]")) clear();
      }}
    >
      <HoverHighlightContext.Provider value={hover}>
        {props.children}
      </HoverHighlightContext.Provider>
      {/* After the items, so `first:` rules on the real first item still apply;
          the negative z-index keeps it behind their labels. */}
      <span
        className={cn(
          "absolute top-0 -z-10 pointer-events-none",
          axis === "both" && "left-0",
          highlight.slide &&
            "transition-transform duration-100 ease-out-quint motion-reduce:transition-none",
          hoveredId === undefined ? "opacity-0" : "opacity-100",
          highlightClassName,
        )}
        style={
          axis === "both"
            ? {
                width: highlight.width,
                height: highlight.height,
                transform: `translate(${highlight.left}px, ${highlight.top}px)`,
              }
            : {
                height: highlight.height,
                transform: `translateY(${highlight.top}px)`,
              }
        }
      />
    </div>
  );
}

/**
 * Joins the surrounding `HoverHighlightArea`.
 * `inArea` is false outside one, where the item keeps its own hover style.
 * Spread `itemProps` on the item's element.
 */
export function useHoverHighlightItem() {
  const id = React.useId();
  const hover = React.useContext(HoverHighlightContext);
  const onHover = hover?.onHover;
  const onRemove = hover?.onRemove;

  useEffect(() => () => onRemove?.(id), [id, onRemove]);

  return {
    inArea: !!hover,
    isHovered: hover?.hoveredId === id,
    itemProps: {
      "data-hover-item": "",
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) =>
        onHover?.(id, e.currentTarget),
    },
  };
}
