type FitGroupCountInput = {
  /** Right edge of each group badge, measured from the left of the first one. */
  badgeEnds: number[];
  /** Width the groups, the "+N" badge and the trailing content may take. */
  available: number;
  /** Width of the "+N" badge that stands for the groups left out. */
  overflowWidth: number;
  /** Width of the content after the groups, e.g. an edit button; 0 if none. */
  trailingWidth: number;
  badgeGap: number;
  trailingGap: number;
};

/**
 * How many groups fit in front of a "+N" badge for the rest.
 * Returns 0 when not even one fits, so the caller shows a summary instead.
 */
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
