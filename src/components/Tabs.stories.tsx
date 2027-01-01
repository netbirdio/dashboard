import { SegmentedTabs } from "@components/SegmentedTabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@components/Tabs";
import {
  SlidingTabs,
  SlidingTabsList,
  SlidingTabsTrigger,
} from "@components/ui/SlidingTabs";
import { VerticalTabs } from "@components/VerticalTabs";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import {
  AlertOctagon,
  Cog,
  FolderGit2,
  GlobeIcon,
  MonitorSmartphoneIcon,
  ShieldCheck,
  TerminalSquare,
} from "lucide-react";
import { userEvent, waitFor } from "storybook/test";
import { Controlled, padded } from "@/storybook/components";

const meta: Meta = {
  title: "Components/Tabs",
  decorators: [padded],
};
export default meta;

export const Horizontal: StoryObj = {
  tags: ["capture-hover", "capture-focus"],
  render: () => (
    <div className={"w-[720px]"}>
      <Tabs defaultValue={"peer-approval"}>
        <TabsList justify={"start"} className={"px-4"}>
          <TabsTrigger value={"peer-approval"}>
            <FolderGit2 size={14} />
            Peer Approval
          </TabsTrigger>
          <TabsTrigger value={"settings"} data-capture={""}>
            <Cog size={14} />
            Settings
          </TabsTrigger>
          <TabsTrigger value={"danger"}>
            <AlertOctagon size={14} />
            Danger Zone
          </TabsTrigger>
          <TabsTrigger value={"disabled"} disabled>
            Disabled
          </TabsTrigger>
        </TabsList>
        <TabsContent value={"peer-approval"} className={"px-4 text-sm"}>
          Tab content for peer approval.
        </TabsContent>
      </Tabs>
    </div>
  ),
};

const peerTabs = [
  { value: "overview", label: "Overview", icon: MonitorSmartphoneIcon },
  { value: "network-routes", label: "Network Routes", icon: FolderGit2 },
  { value: "accessible-peers", label: "Accessible Peers", icon: ShieldCheck },
  { value: "reverse-proxies", label: "Reverse Proxies", icon: GlobeIcon },
  { value: "peer-job", label: "Remote Jobs", icon: TerminalSquare },
];

const PeerLikeTabs = () => (
  <Tabs defaultValue={"overview"}>
    <TabsList justify={"start"} className={"px-8"}>
      {peerTabs.map(({ value, label, icon: Icon }) => (
        <TabsTrigger key={value} value={value}>
          <Icon size={16} />
          {label}
        </TabsTrigger>
      ))}
    </TabsList>
    <TabsContent value={"overview"} className={"px-8 text-sm"}>
      The tab bar must not show scrollbars when everything fits.
    </TabsContent>
  </Tabs>
);

// A throwing play function fails the visual regression capture,
// so these layout checks run in a real browser on every PR.
const assertTabBarLayout =
  (expectHorizontalScroll: boolean) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    const viewport = canvasElement.querySelector<HTMLElement>(
      '[role="tablist"] [data-radix-scroll-area-viewport]',
    );
    if (!viewport) throw new Error("Tab bar viewport not found");

    const wrapper = viewport.firstElementChild as HTMLElement;
    const display = getComputedStyle(wrapper).display;
    if (display !== "block") {
      throw new Error(`Tab bar content wrapper is display: ${display}`);
    }
    if (viewport.scrollHeight > viewport.clientHeight) {
      throw new Error("Tab bar overflows vertically");
    }
    const scrollsHorizontally = viewport.scrollWidth > viewport.clientWidth;
    if (scrollsHorizontally !== expectHorizontalScroll) {
      throw new Error(
        `Tab bar ${
          scrollsHorizontally ? "scrolls" : "does not scroll"
        } horizontally`,
      );
    }

    // The edge fade is measured after layout, so it may lag the first paint.
    await waitFor(() => {
      const faded = viewport.style.maskImage.includes("transparent");
      if (faded !== expectHorizontalScroll) {
        throw new Error(`Tab bar edge fade is ${faded ? "shown" : "missing"}`);
      }
    });
    if (!expectHorizontalScroll) return;

    // The scrollbar only mounts on hover, and has to sit above the triggers,
    // or grabbing it activates the tab underneath instead of scrolling.
    await userEvent.hover(viewport);
    const thumb = await waitFor(() => {
      const el = viewport.parentElement?.querySelector(
        ':scope > [data-orientation="horizontal"] > div',
      );
      if (!el) throw new Error("Tab bar scrollbar did not appear on hover");
      return el;
    });
    const rect = thumb.getBoundingClientRect();
    const hit = document.elementFromPoint(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
    );
    if (hit?.closest('[role="tab"]')) {
      throw new Error("A tab covers the tab bar's scrollbar");
    }
  };

/**
 * Safari at a fractional zoom (115%) used to show both scrollbars on the
 * tab bar. CSS `zoom` produces the same fractional sizes, so open this story
 * in Safari to check it, or zoom the browser itself.
 */
export const HorizontalZoomed: StoryObj = {
  render: () => (
    <div className={"w-[900px]"} style={{ zoom: 1.15 }}>
      <PeerLikeTabs />
    </div>
  ),
  play: assertTabBarLayout(false),
};

export const HorizontalOverflow: StoryObj = {
  render: () => (
    <div className={"w-[420px]"}>
      <PeerLikeTabs />
    </div>
  ),
  play: assertTabBarLayout(true),
};

export const Segmented: StoryObj = {
  tags: ["capture-hover", "capture-focus"],
  render: () => (
    <div className={"w-[480px]"}>
      <Controlled initial={"cli"}>
        {(v, set) => (
          <SegmentedTabs value={v} onChange={set}>
            <SegmentedTabs.List className={"rounded-lg border"}>
              <SegmentedTabs.Trigger value={"cli"}>
                <TerminalSquare size={16} />
                CLI
              </SegmentedTabs.Trigger>
              <SegmentedTabs.Trigger
                value={"gui"}
                data-testid={"segmented-gui"}
              >
                <MonitorSmartphoneIcon size={16} />
                Desktop Client
              </SegmentedTabs.Trigger>
              <SegmentedTabs.Trigger value={"off"} disabled>
                Disabled
              </SegmentedTabs.Trigger>
            </SegmentedTabs.List>
            <SegmentedTabs.Content value={"cli"}>
              <div className={"text-sm p-4"}>Segmented content</div>
            </SegmentedTabs.Content>
          </SegmentedTabs>
        )}
      </Controlled>
    </div>
  ),
  play: ({ canvasElement }) => {
    canvasElement
      .querySelector("[data-testid=segmented-gui]")
      ?.setAttribute("data-capture", "");
  },
};

export const Vertical: StoryObj = {
  tags: ["capture-hover", "capture-focus"],
  render: () => (
    <div className={"w-[720px] h-[300px] overflow-hidden relative"}>
      <VerticalTabs value={"authentication"} onChange={() => {}}>
        <VerticalTabs.List>
          <VerticalTabs.Trigger value={"authentication"}>
            <ShieldCheck size={14} />
            Authentication
          </VerticalTabs.Trigger>
          <VerticalTabs.Trigger
            value={"networks"}
            data-testid={"vertical-networks"}
          >
            <GlobeIcon size={14} />
            Networks
          </VerticalTabs.Trigger>
          <VerticalTabs.Trigger value={"danger"}>
            <AlertOctagon size={14} />
            Danger Zone
          </VerticalTabs.Trigger>
          <VerticalTabs.Trigger value={"disabled"} disabled>
            Disabled
          </VerticalTabs.Trigger>
        </VerticalTabs.List>
        <div className={"p-6 text-sm"}>Vertical tab content</div>
      </VerticalTabs>
    </div>
  ),
  play: ({ canvasElement }) => {
    canvasElement
      .querySelector("[data-testid=vertical-networks]")
      ?.setAttribute("data-capture", "");
  },
};

export const Sliding: StoryObj = {
  tags: ["capture-hover"],
  render: () => (
    <div className={"w-[480px]"}>
      <SlidingTabs>
        <SlidingTabsList>
          <SlidingTabsTrigger
            value={"peer"}
            title={"Routing peer"}
            description={"Route traffic through one peer."}
            icon={<MonitorSmartphoneIcon size={16} />}
            iconClass={"bg-gradient-to-tr from-netbird-500 to-netbird-400"}
          />
          <SlidingTabsTrigger
            value={"group"}
            title={"Peer group"}
            description={"Route through every peer in a group."}
            icon={<FolderGit2 size={16} />}
            iconClass={"bg-gradient-to-tr from-sky-500 to-sky-400"}
          />
        </SlidingTabsList>
      </SlidingTabs>
    </div>
  ),
};
