import { cacheLife, cacheTag } from "next/cache";

/** The tag on every query that reads what `load` writes; `/api/refresh` expires it. */
export const LOADED_DATA = "loaded-data";

/** Call first in a cached query. Loaded data changes only when a load refreshes it by its tag,
 * so it is kept for as long as Next allows: on Vercel every re-render of a page is a billed
 * ISR write, and a shorter life only renders unchanged pages again. */
export function cacheLoadedData(life: "minutes" | "max" = "max"): void {
  if (life === "minutes") cacheLife("minutes");
  else cacheLife("max");
  cacheTag(LOADED_DATA);
}
