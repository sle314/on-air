/** Room kept between an open panel and the window's edge. */
const EDGE = 8;

/** The sideways shift that keeps an open panel on screen; `box` already includes `current`. */
export function panelShift(
  box: { left: number; width: number },
  current: number,
  viewportWidth: number,
): number {
  const unshifted = box.left - current;
  const over = unshifted + box.width - (viewportWidth - EDGE);
  if (over > 0) return -Math.min(over, unshifted - EDGE);
  return unshifted < EDGE ? EDGE - unshifted : 0;
}
