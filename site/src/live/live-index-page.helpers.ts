import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { concertRow, type LiveText, liveFacts } from "@/live/live-page.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";
import { artistPath } from "@/shared/urls";

/** How many of the latest concerts the Live page lists. */
export const LATEST_CONCERTS = 20;

export type LiveIndexText = LiveText & Translate<"liveIndex.empty">;

/** A band, linking its page, with its concerts' facts. */
export function bandRow(band: LiveSeries, t: LiveText): ListRow {
  return {
    key: `band-${band.id}`,
    href: artistPath(band.artistSlug),
    title: band.name,
    detail: liveFacts(band, t),
  };
}

/** The Live page: every band with its concerts' facts, and the latest concerts of all of
 * them, each opening to its setlist. */
export function liveIndexPageView({
  bands,
  concerts,
  t,
  tc,
}: {
  bands: LiveSeries[];
  concerts: BandConcert[];
  t: LiveIndexText;
  tc: FormerText;
}) {
  return {
    empty: bands.length === 0,
    emptyText: t("liveIndex.empty"),
    bandRows: bands.map((band) => bandRow(band, t)),
    concertRows: concerts.map((concert): ListRow => {
      const row = concertRow(concert, concert.artistSlug, t, tc);
      return { ...row, detail: joined(concert.bandName, row.detail) };
    }),
  };
}
