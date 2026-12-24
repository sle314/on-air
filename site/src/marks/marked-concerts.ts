import { createPageStore } from "@/marks/page-store";

// Imported when first used, so pages and tests that only draw rows never load the server's
// sign-in and database code.
const actions = () => import("@/marks/actions");

/** The page's one store of the visitor's concert marks. */
export const markedConcerts = createPageStore<number>({
  load: () => actions().then((found) => found.markedConcerts()),
  set: (eventId, marked) => actions().then((found) => found.setConcertMark(eventId, marked)),
});
