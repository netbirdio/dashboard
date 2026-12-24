import {
  HoverHighlightArea,
  useHoverHighlightItem,
} from "@components/HoverHighlightArea";
import { ScrollArea, ScrollAreaViewport } from "@components/ScrollArea";
import { TabContext, useTabContext } from "@components/Tabs";
import * as Tabs from "@radix-ui/react-tabs";
import { TabsTrigger } from "@radix-ui/react-tabs";
import { cn } from "@utils/helpers";
import { usePathname, useRouter } from "next/navigation";
import React from "react";
import { useAnnouncement } from "@/contexts/AnnouncementProvider";
import { useScrollEdges } from "@/hooks/useScrollEdges";
import { headerHeight } from "@/layouts/Header";

type Props = {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
};

const TabSwitchContext = React.createContext<{
  switchTab: (value: string) => void;
}>({
  switchTab: () => {},
});

export const useTabSwitchContext = () => {
  return React.useContext(TabSwitchContext);
};

function VerticalTabs({ value, onChange, children }: Props) {
  return (
    <TabContext.Provider value={value || ""}>
      <TabSwitchContext.Provider
        value={{
          switchTab: (value: string) => {
            onChange(value);
          },
        }}
      >
        <Tabs.Root
          orientation={"vertical"}
          className={"block lg:flex bg-nb-gray"}
          value={value}
          onValueChange={(value) => onChange(value)}
        >
          {children}
        </Tabs.Root>
      </TabSwitchContext.Provider>
    </TabContext.Provider>
  );
}

function List({ children }: { children: React.ReactNode }) {
  const { bannerHeight } = useAnnouncement();
  const viewport = React.useRef<HTMLDivElement>(null);
  // A fade at whichever end still has tabs behind it, on top of the scrollbar
  // rather than instead of it.
  const overflows = useScrollEdges(viewport);

  const fade =
    "absolute top-0 bottom-2.5 w-16 pointer-events-none transition-opacity lg:hidden";

  return (
    <Tabs.List
      className={cn(
        "shrink-0 bg-nb-gray",
        "border-b lg:border-b-0 lg:border-r border-nb-gray-800 dark:border-nb-gray-930",
        // PageContainer is the scroll container, so without this the tab list
        // scrolls away with the tab content. Pinned to the top of it instead,
        // and given its own overflow so a list taller than the viewport can
        // still be reached.
        //
        // The height has to come from CSS, not a JS media query: as a flex item
        // with height auto the list stretches to the full content height, and a
        // sticky element as tall as its containing block has nowhere to stick.
        // useMediaQuery reports false during SSR and the first client render,
        // so that is exactly what the desktop sidebar got until it resolved.
        //
        // The offset is the header plus whatever the announcement banner is
        // taking, the same figure DashboardLayout and Navigation use. It comes
        // through a variable so the breakpoint stays in CSS, and it is always a
        // length, so the height never falls back to auto.
        "h-auto lg:h-[calc(100vh_-_var(--nb-tabs-offset))] lg:sticky lg:top-0 lg:overflow-y-auto",
      )}
      style={
        {
          // bannerHeight is undefined outside the provider, and NaNpx would make
          // the calc invalid and drop the height back to auto.
          "--nb-tabs-offset": `${headerHeight + (bannerHeight ?? 0)}px`,
        } as React.CSSProperties
      }
    >
      {/* Below lg the tabs are a horizontal strip, and ScrollArea gives it the
          same styled scrollbar the rest of the app uses. On lg the Root and
          Viewport are display:contents, so they leave the layout and the tab
          column sits directly in the list as before. */}
      <ScrollArea className={"w-full lg:contents"} withoutViewport>
        <ScrollAreaViewport ref={viewport} className={"lg:contents"}>
          {/* The padding belongs inside the scroll area: outside it, the
              scrollbar sits over the items, and the leading gap does not
              travel with the content. */}
          <HoverHighlightArea
            highlightClassName={"rounded-md bg-nb-gray-900/50"}
            className={cn(
              "flex flex-nowrap gap-[1px] whitespace-nowrap items-start",
              "px-4 pt-3 pb-3 lg:px-3 lg:pt-2.5 lg:pb-4 lg:flex-col lg:gap-0.75",
            )}
          >
            {children}
          </HoverHighlightArea>
        </ScrollAreaViewport>

        <div
          aria-hidden
          className={cn(
            fade,
            "left-0 bg-gradient-to-r from-nb-gray to-transparent",
            overflows.start ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          aria-hidden
          className={cn(
            fade,
            "right-0 bg-gradient-to-l from-nb-gray to-transparent",
            overflows.end ? "opacity-100" : "opacity-0",
          )}
        />
      </ScrollArea>
    </Tabs.List>
  );
}

function Trigger({
  children,
  value,
  disabled = false,
  "data-testid": dataTestId,
  onClick,
}: {
  children: React.ReactNode;
  value: string;
  disabled?: boolean;
  "data-testid"?: string;
  /** Also runs when the tab is already open. */
  onClick?: () => void;
}) {
  const currentValue = useTabContext();
  const pathname = usePathname();
  const router = useRouter();
  const hover = useHoverHighlightItem();
  return (
    <TabsTrigger
      {...hover.itemProps}
      data-settings-tab={value}
      disabled={disabled}
      data-testid={dataTestId}
      className={cn(
        "py-1.25 text-smd rounded-md w-full data-[disabled]:opacity-10",
        "lg:pl-3.5 lg:pr-11 px-3 text-center lg:text-left",
        value == currentValue
          ? "bg-nb-gray-920"
          : disabled
          ? ""
          : cn(
              "text-nb-gray-500/85 dark:text-nb-gray-400/90",
              // Inside the list the shared highlight is the hover background.
              !hover.inArea && "hover:bg-nb-gray-900/50",
            ),
      )}
      value={value}
      onClick={() => {
        router.push(pathname + `?tab=${value}`, {
          scroll: false,
        });
        onClick?.();
      }}
    >
      <div
        className={
          "flex items-center w-full justify-center lg:justify-start gap-2.5"
        }
      >
        {children}
      </div>
    </TabsTrigger>
  );
}

VerticalTabs.Trigger = Trigger;
VerticalTabs.List = List;

export { VerticalTabs };
