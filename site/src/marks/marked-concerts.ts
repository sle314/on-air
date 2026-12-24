import { hasSignedInHint, SIGNED_IN_HINT } from "@/account/signed-in-hint";
import { createMarkedConcerts } from "@/marks/marked-concerts-store";

// Imported when first used, so pages and tests that only draw rows never load the server's
// sign-in and database code.
const actions = () => import("@/marks/actions");

/** The page's one store of the visitor's marks. */
export const markedConcerts = createMarkedConcerts({
  load: () => actions().then((found) => found.markedConcerts()),
  set: (eventId, marked) => actions().then((found) => found.setConcertMark(eventId, marked)),
  hasHint: () => hasSignedInHint(document.cookie),
  clearHint: () => {
    document.cookie = `${SIGNED_IN_HINT}=; path=/; max-age=0`;
  },
});

// A page restored by Back keeps the marks it had drawn, even after a sign-out in between.
if (typeof window !== "undefined") {
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) markedConcerts.reload();
  });
}
