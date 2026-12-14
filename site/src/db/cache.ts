import { cacheLife, cacheTag } from "next/cache";

/** The tag on every query that reads what `load` writes; `/api/refresh` expires it. */
export const LOADED_DATA = "loaded-data";

/** Call first in a cached query. A load refreshes it by its tag at once; the life bounds how
 * stale a page gets when that refresh is lost, since a restart forgets expired tags. */
export function cacheLoadedData(life: "minutes" | "hours" = "hours"): void {
  if (life === "minutes") cacheLife("minutes");
  else cacheLife("hours");
  cacheTag(LOADED_DATA);
}
