import { hasSignedInHint, SIGNED_IN_HINT } from "@/account/signed-in-hint";
import { createMarkedSet, reloadOnRestore } from "@/marks/marked-store";

// Imported when first used, so pages and tests that only draw rows never load the server's
// sign-in and database code.
const actions = () => import("@/marks/actions");

/** The page's one store of the visitor's concert marks. */
export const markedConcerts = createMarkedSet<number>({
  load: () => actions().then((found) => found.markedConcerts()),
  set: (eventId, marked) => actions().then((found) => found.setConcertMark(eventId, marked)),
  hasHint: () => hasSignedInHint(document.cookie),
  clearHint: () => {
    document.cookie = `${SIGNED_IN_HINT}=; path=/; max-age=0`;
  },
});

reloadOnRestore(markedConcerts);
