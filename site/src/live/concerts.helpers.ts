import { type FormerText, localCountryName } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { byOrder, earliest, latest, lowest, most, type TableSpec } from "@/list/table";
import type { ConcertSummary, LiveSeries } from "@/live/queries";
import { artistConcertsPath, concertPath } from "@/shared/urls";

export type LiveMessage =
  | "live.known"
  | "live.playedOn"
  | "live.playedFrom"
  | "live.empty"
  | "live.setlistUnknown"
  | "live.bandConcert"
  | "units.concerts"
  | "units.songs"
  | "table.sorts.newest"
  | "table.sorts.oldest";

export type LiveText = Translate<LiveMessage>;

/** On one date, the concert played later comes first when newest are first. */
export const CONCERT_TABLE: TableSpec<ConcertSummary, "newest" | "oldest"> = {
  sorts: ["newest", "oldest"],
  order: {
    newest: byOrder(
      latest((c) => c.date),
      most((c) => c.dayOrder),
      most((c) => c.id),
    ),
    oldest: byOrder(
      earliest((c) => c.date),
      lowest((c) => c.dayOrder),
      lowest((c) => c.id),
    ),
  },
  ranks: false,
  countriesOf: (concert) => (concert.country ? [concert.country] : []),
  dated: true,
};

/** "Venue, City, Country": the parts known. */
export function placeOf(
  concert: Pick<ConcertSummary, "venue" | "city" | "country"> & { state?: string | null },
  tc: FormerText,
): string | undefined {
  const country = concert.country ? localCountryName(concert.country, tc) : null;
  const parts = [concert.venue, concert.city, concert.state, country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/** Titled by its date, as an episode is; a concert whose songs aren't known says so. */
/** The band a concert row links under and pictures. */
export type ConcertBand = Pick<LiveSeries, "artistSlug" | "imageUrl" | "imageLogo">;

export function concertRow(
  concert: ConcertSummary,
  band: ConcertBand,
  t: LiveText,
  tc: FormerText,
): ListRow {
  const place = placeOf(concert, tc);
  const name = spoken(airDate(concert.date), place);
  return {
    key: `concert-${concert.id}`,
    href: concertPath(band.artistSlug, concert.id, concert.date, concert.city),
    title: airDate(concert.date),
    image: band.imageUrl,
    portrait: true,
    logo: band.imageLogo,
    detail: joined(place, concert.tour ?? undefined),
    count: concert.songs > 0 ? t("units.songs", { count: concert.songs }) : undefined,
    badge: concert.songs > 0 ? undefined : { text: t("live.setlistUnknown"), variant: "outline" },
    // Opens to its setlist, when its songs are known.
    node: concert.songs > 0 ? { kind: "concert", id: concert.id } : undefined,
    concert: { id: concert.id, name },
    favorite: { kind: "concert", ref: concert.id, name },
  };
}

/** "1,655 concerts · 1,482 with a known setlist · 174 songs · played from … to …" */
export function liveFacts(series: LiveSeries, t: LiveText): string | undefined {
  const first = series.firstDate ? airDate(series.firstDate) : null;
  const last = series.lastDate ? airDate(series.lastDate) : null;
  return joined(
    t("units.concerts", { count: series.concerts }),
    t("live.known", { count: series.known }),
    t("units.songs", { count: series.songs }),
    first && last
      ? first === last
        ? t("live.playedOn", { date: first })
        : t("live.playedFrom", { first, last })
      : undefined,
  );
}

/** The table of a band's concerts, on its artist's page. */
export function concertTableView(series: LiveSeries, t: LiveText, tc: FormerText) {
  return {
    base: artistConcertsPath(series.artistSlug),
    toRow: (concert: ConcertSummary) => concertRow(concert, series, t, tc),
    sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
    emptyText: t("live.empty"),
  };
}

/** A concert's parts as a screen reader says them, the known ones only. */
export function spoken(...parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join(", ");
}
