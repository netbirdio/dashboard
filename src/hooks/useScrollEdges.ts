import { RefObject, useEffect, useState } from "react";

export type ScrollEdges = { start: boolean; end: boolean };

/**
 * Reports whether a horizontally scrolling element has content hidden
 * past its start or end edge, e.g. to fade the edge that can still scroll.
 */
export const useScrollEdges = (
  ref: RefObject<HTMLElement | null>,
): ScrollEdges => {
  const [edges, setEdges] = useState<ScrollEdges>({
    start: false,
    end: false,
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // The 1px slack absorbs fractional scroll positions at browser zoom.
    const measure = () => {
      const max = el.scrollWidth - el.clientWidth;
      const start = el.scrollLeft > 1;
      const end = el.scrollLeft < max - 1;
      setEdges((prev) =>
        prev.start === start && prev.end === end ? prev : { start, end },
      );
    };

    // ResizeObserver fires once on observe, which covers the initial state
    // without calling setState straight from the effect body.
    const resize = new ResizeObserver(measure);
    resize.observe(el);

    // A permission-gated trigger appearing later changes scrollWidth without
    // resizing the element, which a ResizeObserver alone would miss.
    const mutation = new MutationObserver(measure);
    mutation.observe(el, { childList: true, subtree: true });

    el.addEventListener("scroll", measure, { passive: true });

    return () => {
      resize.disconnect();
      mutation.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [ref]);

  return edges;
};
