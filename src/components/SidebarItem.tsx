"use client";

import * as Collapsible from "@radix-ui/react-collapsible";
import { cn } from "@utils/helpers";
import { useGuardedRouter } from "@utils/navigation-guard";
import classNames from "classnames";
import { ChevronDownIcon, ChevronUpIcon, DotIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import React, { useEffect, useMemo } from "react";
import { useApplicationContext } from "@/contexts/ApplicationProvider";
import { useToggleAnimation } from "@/modules/navigation/useToggleAnimation";
import { withDefaultIconSize } from "@/modules/navigation/withDefaultIconSize";

export type SidebarItemProps = {
  onClick?: () => void;
  icon?: React.ReactNode;
  children?: React.ReactNode;
  label?: React.ReactNode;
  collapsible?: boolean;
  className?: string;
  isChild?: boolean;
  href?: string;
  exactPathMatch?: boolean;
  target?: string;
  labelClassName?: string;
  /**
   * Other pages this entry stands for, so it is active there too: pages
   * reached through tabs on its page.
   * Each covers itself and the pages below it.
   */
  activeRoutes?: readonly string[];
  /** Pages that unfold this entry's parent without making the entry active. */
  openRoutes?: readonly string[];
  visible: boolean;
};

const NO_ROUTES: readonly string[] = [];

type SidebarHover = {
  hoveredId: string | undefined;
  onHover: (id: string, item: HTMLElement) => void;
  /** The item is gone, e.g. its section closed: drop the highlight if it is on it. */
  onRemove: (id: string) => void;
};

const SidebarHoverContext = React.createContext<SidebarHover | null>(null);

type Highlight = {
  id: string | undefined;
  top: number;
  height: number;
  slide: boolean;
  /** Which side of the `data-nav-hover-break` element the item is on. */
  afterBreak: boolean;
};

/**
 * Wraps the sidebar's items and draws one hover highlight for all of them.
 * It slides from item to item and stays put while the pointer crosses
 * the gaps between them, instead of blinking off and on for each item.
 * It appears and disappears without a fade.
 * An element marked `data-nav-hover-break` splits the items into separate lists.
 */
export function SidebarHoverArea(
  props: Readonly<React.HTMLAttributes<HTMLDivElement>>,
) {
  const area = React.useRef<HTMLDivElement>(null);
  const [highlight, setHighlight] = React.useState<Highlight>({
    id: undefined,
    top: 0,
    height: 0,
    slide: false,
    afterBreak: false,
  });

  const onHover = React.useCallback((id: string, item: HTMLElement) => {
    // Touch fires a hover on tap, where the highlight would stick.
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches)
      return;
    if (!area.current) return;
    const top =
      item.getBoundingClientRect().top -
      area.current.getBoundingClientRect().top;
    // Slides only between items: when the pointer enters the sidebar,
    // the highlight appears at that item instead of travelling to it.
    const gap = area.current.querySelector("[data-nav-hover-break]");
    const afterBreak =
      !!gap &&
      !!(gap.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING);
    setHighlight((previous) => ({
      id,
      top,
      height: item.offsetHeight,
      // The lists on either side of the break are separate:
      // the highlight never travels from one to the other.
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
          !!control && !control.hasAttribute("data-nav-hover-item");
        if (onOtherControl || target.closest("[data-nav-hover-break]")) clear();
      }}
    >
      <SidebarHoverContext.Provider value={hover}>
        {props.children}
      </SidebarHoverContext.Provider>
      {/* After the items, because the first group drops its divider with `first:`;
          the negative z-index keeps it behind their labels. */}
      <span
        className={cn(
          "absolute left-3 right-3 top-0 -z-10 rounded-lg pointer-events-none",
          "bg-gray-200 dark:bg-nb-gray-900/50",
          highlight.slide &&
            "transition-transform duration-100 ease-out-quint motion-reduce:transition-none",
          hoveredId === undefined ? "opacity-0" : "opacity-100",
        )}
        style={{
          height: highlight.height,
          transform: `translateY(${highlight.top}px)`,
        }}
      />
    </div>
  );
}

export default function SidebarItem({
  icon,
  children,
  label,
  collapsible = false,
  className,
  isChild = false,
  href = "",
  exactPathMatch = false,
  target = "_self",
  labelClassName,
  activeRoutes = NO_ROUTES,
  visible,
}: Readonly<SidebarItemProps>) {
  const path = usePathname();
  const id = React.useId();
  const hover = React.useContext(SidebarHoverContext);
  const isHovered = hover?.hoveredId === id;
  const onRemove = hover?.onRemove;
  useEffect(() => () => onRemove?.(id), [id, onRemove]);

  // Hrefs of nested child items, so a collapsible parent without its
  // own href (e.g. "Network Routing") can still tell when one of its
  // children matches the current route.
  const childRoutes = useMemo(() => {
    const routes: { href: string; exact: boolean }[] = [];
    React.Children.forEach(children, (child) => {
      if (!React.isValidElement(child)) return;
      const props = child.props as Partial<SidebarItemProps>;
      if (props.href) {
        routes.push({ href: props.href, exact: !!props.exactPathMatch });
      }
      [...(props.activeRoutes ?? []), ...(props.openRoutes ?? [])].forEach(
        (route) => routes.push({ href: route, exact: false }),
      );
    });
    return routes;
  }, [children]);

  // Check if any child route is active (for collapsible items)
  const hasActiveChild = useMemo(() => {
    if (!collapsible) return false;
    if (href && (path === href || path.startsWith(href + "/"))) return true;
    return childRoutes.some(({ href: childHref, exact }) =>
      exact
        ? path === childHref
        : path === childHref || path.startsWith(childHref + "/"),
    );
  }, [collapsible, href, path, childRoutes]);

  const [open, setOpen] = React.useState(hasActiveChild);
  const toggleAnimation = useToggleAnimation(open);

  // Open the collapsible if a child route becomes active
  useEffect(() => {
    if (hasActiveChild && !open) {
      setOpen(true);
    }
  }, [hasActiveChild]);
  const router = useGuardedRouter();
  const { mobileNavOpen, toggleMobileNav, isNavigationCollapsed } =
    useApplicationContext();

  const handleClick = () => {
    const preventRedirect = href
      ? exactPathMatch
        ? path == href
        : path.includes(href)
      : false;
    if (collapsible && href) return;
    if (collapsible && mobileNavOpen) return;
    if (collapsible && open) return;
    if (preventRedirect) return;
    if (target == "_blank") return window.open(href, "_blank");
    if (mobileNavOpen) toggleMobileNav();
    router.push(href);
  };

  const isActive = useMemo(() => {
    if (collapsible) return false;
    const own = href
      ? exactPathMatch
        ? path == href
        : path.includes(href)
      : false;
    return (
      own ||
      activeRoutes.some(
        (route) => path === route || path.startsWith(`${route}/`),
      )
    );
  }, [path, href, exactPathMatch, collapsible, activeRoutes]);

  if (!visible) return;

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={(next) => {
        // Plain items toggle too when clicked, but have nothing to animate.
        if (collapsible) toggleAnimation.onToggle(next);
        setOpen(next);
      }}
      data-nav-item={href || undefined}
    >
      <Collapsible.Trigger asChild>
        <li className={"px-3 cursor-pointer list-none"}>
          <button
            className={classNames(
              "group/nav-item rounded-lg text-xsm w-full relative font-normal",
              className,
              isChild ? "pl-6.5 pr-2 py-1.5 mt-px" : "py-1.5 pl-2.5 pr-3",
              isActive
                ? "text-gray-900 bg-gray-200 dark:text-white dark:bg-nb-gray-900"
                : "text-gray-600 dark:text-nb-gray-350/90",
              // Inside a hover area the shared highlight is the background,
              // and the text follows it rather than the pointer.
              !isActive &&
                (hover
                  ? "data-[hovered]:text-gray-800 dark:data-[hovered]:text-nb-gray-300"
                  : "hover:bg-gray-200 hover:text-gray-800 dark:hover:bg-nb-gray-900/50 dark:hover:text-nb-gray-300"),
            )}
            data-hovered={isHovered || undefined}
            data-nav-hover-item={""}
            onMouseEnter={(e) => hover?.onHover(id, e.currentTarget)}
            onClick={handleClick}
            data-testid={"left-navigation-item"}
          >
            {isChild && isNavigationCollapsed && !mobileNavOpen && (
              <div
                className={
                  "absolute left-0 top-0 w-full h-full flex items-center justify-center group-hover/navigation:hidden text-[10px]"
                }
              >
                <DotIcon size={14} className={"shrink-0"} />
              </div>
            )}
            <div
              className={classNames(
                "flex w-full items-center shrink-0 ",
                href == "" ? "disabled pointer-events-none" : "",
              )}
            >
              <span data-active={isActive} />
              {icon && (
                // A fixed slot, so 14px and 16px icons centre in the
                // icon-only sidebar and every label starts at the same place.
                // Fills skip Lucide icons, which are outlines in the text colour.
                <span
                  className={cn(
                    "flex w-[16px] shrink-0 justify-center",
                    isActive
                      ? "[&>svg:not(.lucide)]:fill-gray-900 dark:[&>svg:not(.lucide)]:fill-white"
                      : cn(
                          "dark:[&>svg:not(.lucide)]:fill-nb-gray-350/90",
                          hover
                            ? "group-data-[hovered]/nav-item:[&>svg:not(.lucide)]:fill-gray-700 dark:group-data-[hovered]/nav-item:[&>svg:not(.lucide)]:fill-nb-gray-300"
                            : "group-hover/nav-item:[&>svg:not(.lucide)]:fill-gray-700 dark:group-hover/nav-item:[&>svg:not(.lucide)]:fill-nb-gray-300",
                        ),
                  )}
                >
                  {withDefaultIconSize(icon)}
                </span>
              )}

              <span
                className={cn(
                  "px-3 whitespace-nowrap flex-1 w-full text-left",
                  labelClassName,
                  isNavigationCollapsed &&
                    !mobileNavOpen &&
                    "opacity-0 group-hover/navigation:opacity-100",
                )}
              >
                {label}
              </span>
              {collapsible &&
                (open ? (
                  <ChevronUpIcon
                    size={18}
                    className={cn(
                      "shrink-0",
                      isNavigationCollapsed &&
                        !mobileNavOpen &&
                        "opacity-0 group-hover/navigation:opacity-100",
                    )}
                  />
                ) : (
                  <ChevronDownIcon
                    size={18}
                    className={cn(
                      "shrink-0",
                      isNavigationCollapsed &&
                        !mobileNavOpen &&
                        "opacity-0 group-hover/navigation:opacity-100",
                    )}
                  />
                ))}
            </div>
          </button>
        </li>
      </Collapsible.Trigger>
      {collapsible && (
        <Collapsible.Content
          className={cn("overflow-hidden", toggleAnimation.className)}
          onAnimationEnd={toggleAnimation.onAnimationEnd}
        >
          {children}
        </Collapsible.Content>
      )}
    </Collapsible.Root>
  );
}
