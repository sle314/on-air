import { PLACES, type PlaceField, SLOTS, type Slot } from "@/live/band-highlights";

/** Where a band's highlights popovers load from. */
export const BAND_PANELS = "/api/band-highlights";

/** What a band highlights popover lists: a year's concerts, the songs first played in a year,
 * the concerts in one place, or those where a song came in a slot of the setlist. */
export type BandPanelSubject =
  | { panel: "year"; year: number }
  | { panel: "debut"; year: number }
  | { panel: "place"; of: PlaceField; key: string }
  | { panel: "slot"; rec: string; slot: Slot };

const YEAR = /^\d{4}$/;

const keyOf = <T extends object>(known: T, value: string | null) =>
  Object.keys(known).find((each): each is Extract<keyof T, string> => each === value) ?? null;

/** The band and subject a popover's address names, or null when it names none. */
export function parseBandPanelRequest(
  panel: string,
  search: URLSearchParams,
): { band: string; subject: BandPanelSubject } | null {
  const band = search.get("band");
  const subject = subjectOf(panel, search);
  return band && subject ? { band, subject } : null;
}

function subjectOf(panel: string, search: URLSearchParams): BandPanelSubject | null {
  switch (panel) {
    case "year":
    case "debut": {
      const year = search.get("year") ?? "";
      return YEAR.test(year) ? { panel, year: Number(year) } : null;
    }
    case "place": {
      const of = keyOf(PLACES, search.get("of"));
      const key = search.get("key");
      return of && key ? { panel, of, key } : null;
    }
    case "slot": {
      const slot = keyOf(SLOTS, search.get("slot"));
      const rec = search.get("rec");
      return slot && rec ? { panel, rec, slot } : null;
    }
    default:
      return null;
  }
}
