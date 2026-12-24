"use client";

import { ScrollArea, ScrollAreaViewport } from "@components/ScrollArea";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "@utils/helpers";
import { motion } from "framer-motion";
import * as React from "react";
import { useState } from "react";
import { ScrollEdges, useScrollEdges } from "@/hooks/useScrollEdges";

export const TabContext = React.createContext("");

export const useTabContext = () => {
  return React.useContext(TabContext);
};

// The id scopes the sliding indicator to one tab bar, so separate bars never share it.
const TabIndicatorContext = React.createContext({ id: "", value: "" });

// Tab bars whose tabs are separate pages remount on every switch.
// The bar on the new page reads where the switch started and slides from there.
const pageSwitches = new Map<string, { from: string; at: number }>();
const PAGE_SWITCH_WINDOW_MS = 3000;

const pageSwitchOrigin = (id: string | undefined, value: string) => {
  const last = id ? pageSwitches.get(id) : undefined;
  if (!last || last.from === value) return undefined;
  return Date.now() - last.at < PAGE_SWITCH_WINDOW_MS ? last.from : undefined;
};

type HoverLine = {
  left: number;
  width: number;
  visible: boolean;
  slide: boolean;
};

const HOVER_RETURN_MS = 300;

const TabHoverContext = React.createContext<
  (trigger: HTMLElement | null) => void
>(() => {});

const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> & {
    /**
     * Set the same id on a tab bar that several pages render,
     * so the underline slides when a tab leads to another page.
     */
    indicatorId?: string;
  }
>(({ className, onValueChange, indicatorId: fixedId, ...props }, ref) => {
  const [tabValue, setTabValue] = useState(
    props.defaultValue ? props.defaultValue : "",
  );
  const id = React.useId();
  const value = props.value ? props.value : tabValue;
  const [origin, setOrigin] = useState(() => pageSwitchOrigin(fixedId, value));

  // One frame under the previous tab is enough for the indicator to slide from it.
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setOrigin(undefined));
    return () => cancelAnimationFrame(frame);
  }, []);

  const indicator = React.useMemo(
    () => ({ id, value: origin ?? value }),
    [id, origin, value],
  );

  return (
    <TabContext.Provider value={value}>
      <TabIndicatorContext.Provider value={indicator}>
        <TabsPrimitive.Root
          ref={ref}
          value={value}
          onValueChange={(v) => {
            if (fixedId)
              pageSwitches.set(fixedId, { from: value, at: Date.now() });
            setTabValue(v);
            onValueChange && onValueChange(v);
          }}
          className={cn("relative min-w-0", className)}
          {...props}
        />
      </TabIndicatorContext.Provider>
    </TabContext.Provider>
  );
});
Tabs.displayName = TabsPrimitive.Root.displayName;

type TabListProps = {
  hidden?: boolean;
  justify?: "start" | "end" | "center" | "between";
};

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & TabListProps
>(({ className, justify = "center", hidden = false, ...props }, ref) => {
  const viewport = React.useRef<HTMLDivElement>(null);
  const edges = useScrollEdges(viewport);
  const [hover, setHover] = useState<HoverLine>({
    left: 0,
    width: 0,
    visible: false,
    slide: false,
  });

  const leftAt = React.useRef(0);

  const onHover = React.useCallback((trigger: HTMLElement | null) => {
    if (!trigger) {
      leftAt.current = performance.now();
      return setHover((prev) => ({ ...prev, visible: false }));
    }
    // Grazing the edge of the bar on the way to another tab still counts as
    // moving between tabs, so the line slides on instead of restarting.
    const justLeft = performance.now() - leftAt.current < HOVER_RETURN_MS;
    const { offsetLeft: left, offsetWidth: width } = trigger;
    // Slides only between tabs: when the pointer enters the bar,
    // the line fades in at that tab instead of travelling to it.
    setHover((prev) => ({
      left,
      width,
      visible: true,
      slide: prev.visible || justLeft,
    }));
  }, []);

  return (
    !hidden && (
      <TabsPrimitive.List
        ref={ref}
        className={cn(
          "flex flex-nowrap text-neutral-500 dark:text-nb-gray-400 w-full relative",
          className,
          justify == "center" && "justify-center justify-items-end",
          justify == "start" && "justify-start",
          justify == "end" && "justify-end",
          justify == "between" && "justify-between",
        )}
        {...props}
      >
        <span
          className={
            "absolute left-0 dark:bg-nb-gray-900 bg-neutral-200 w-full h-[1px] bottom-0 z-0"
          }
        />
        {/*
          Radix wraps the content in a `display: table` div,
          and WebKit rounds table sizes to whole pixels,
          so at fractional zoom (e.g. 115% in Safari) the content overflows by 1px
          and both scrollbars appear.
          The tab bar only scrolls sideways, and the wrapper is forced to block.
        */}
        <ScrollArea scrollbars={"horizontal"} withoutViewport>
          {/* A mask rather than a coloured overlay, because tab bars sit on
              many different backgrounds. */}
          <ScrollAreaViewport
            ref={viewport}
            className={"[&>div]:!block"}
            style={scrollFadeMask(edges)}
          >
            {/* No z-index here: the scrollbar has to stay above the triggers,
                or dragging it clicks the tab underneath instead. */}
            <div
              className={"relative flex flex-nowrap min-w-full w-max"}
              onMouseLeave={() => onHover(null)}
            >
              {/* Before the tabs, so the active tab's underline paints over it. */}
              <span
                className={cn(
                  "absolute bottom-0 left-0 h-[1px] w-px origin-left pointer-events-none",
                  "bg-neutral-300 dark:bg-nb-gray-700",
                  // Touch fires a hover on tap, where the line would stick.
                  "hidden [@media(hover:hover)_and_(pointer:fine)]:block",
                  "duration-150 ease-out-quint motion-reduce:transition-none",
                  hover.slide
                    ? "transition-[transform,opacity]"
                    : "transition-opacity",
                  hover.visible ? "opacity-100" : "opacity-0",
                )}
                style={{
                  transform: `translateX(${hover.left}px) scaleX(${hover.width})`,
                }}
              />
              <TabHoverContext.Provider value={onHover}>
                {props.children}
              </TabHoverContext.Provider>
            </div>
          </ScrollAreaViewport>
        </ScrollArea>
      </TabsPrimitive.List>
    )
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

const FADE = "4rem";

export const scrollFadeMask = ({
  start,
  end,
}: ScrollEdges): React.CSSProperties | undefined => {
  if (!start && !end) return undefined;
  const from = start ? `transparent, #000 ${FADE}` : "#000";
  const to = end ? `#000 calc(100% - ${FADE}), transparent` : "#000";
  const mask = `linear-gradient(to right, ${from}, ${to})`;
  return { maskImage: mask, WebkitMaskImage: mask };
};

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> & {
    "data-testid"?: string;
  }
>(({ className, "data-testid": dataTestId, ...props }, ref) => {
  const indicator = React.useContext(TabIndicatorContext);
  const onHover = React.useContext(TabHoverContext);

  return (
    <TabsPrimitive.Trigger ref={ref} asChild={true} {...props}>
      <div
        data-testid={dataTestId}
        onMouseEnter={(e) => onHover(e.currentTarget)}
        className={cn(
          "inline-flex items-center transition-colors duration-150 ease-out-quint justify-center whitespace-nowrap px-3 pt-1.5 pb-3 text-sm font-normal",
          "data-[state=active]:text-netbird cursor-pointer  dark:data-[state=active]:text-netbird group/trigger gap-2",
          "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
          "relative data-[state=inactive]:hover:text-neutral-900 dark:data-[state=inactive]:hover:text-nb-gray-500",
          className,
        )}
      >
        {indicator.value === props.value && (
          <motion.div
            layoutId={`tab-indicator-${indicator.id}`}
            // Only a tab change moves it with a slide.
            // Anything else that shifts the bar, like the sidebar collapsing, must not.
            layoutDependency={indicator.value}
            className={
              "absolute h-[1px] left-0 right-0 bottom-[0px] bg-netbird"
            }
            transition={{ type: "spring", bounce: 0, duration: 0.2 }}
          />
        )}

        {props.children}
      </div>
    </TabsPrimitive.Trigger>
  );
});

TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn("mt-2 pt-4 outline-none", className)}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export default function TabsContentPadding({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className={"px-6 py-2"}>{children}</div>;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
