/** A share for a percent message, which says "<1%" for a share that would round to 0%;
 * `smallest` is what the message rounds to. */
export function percentOf(share: number, smallest = 0.01) {
  return { share, under: share > 0 && share < smallest / 2 ? "yes" : "no" };
}
