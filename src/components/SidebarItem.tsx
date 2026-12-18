"use client";

import { useHoverHighlightItem } from "@components/HoverHighlightArea";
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
  const hover = useHoverHighlightItem();
  const isHovered = hover.isHovered;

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
                (hover.inArea
                  ? "data-[hovered]:text-gray-800 dark:data-[hovered]:text-nb-gray-300"
                  : "hover:bg-gray-200 hover:text-gray-800 dark:hover:bg-nb-gray-900/50 dark:hover:text-nb-gray-300"),
            )}
            data-hovered={isHovered || undefined}
            {...hover.itemProps}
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
                          hover.inArea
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
