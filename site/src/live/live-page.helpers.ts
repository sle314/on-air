import { type FormerText, localCountryName } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { byOrder, earliest, latest, lowest, most, type TableSpec } from "@/list/table";
import type { ConcertSummary, LiveSeries } from "@/live/queries";
import { artistPath, concertPath, livePath } from "@/shared/urls";

export type LiveText = Translate<
  | "live.title"
  | "live.known"
  | "live.playedOn"
  | "live.playedFrom"
  | "live.empty"
  | "live.setlistUnknown"
  | "units.concerts"
  | "units.songs"
  | "table.sorts.newest"
  | "table.sorts.oldest"
>;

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
export function concertRow(
  concert: ConcertSummary,
  artistSlug: string,
  t: LiveText,
  tc: FormerText,
): ListRow {
  return {
    key: `concert-${concert.id}`,
    href: concertPath(artistSlug, concert.id, concert.date, concert.city),
    title: airDate(concert.date),
    detail: joined(placeOf(concert, tc), concert.tour ?? undefined),
    count: concert.songs > 0 ? t("units.songs", { count: concert.songs }) : undefined,
    badge: concert.songs > 0 ? undefined : { text: t("live.setlistUnknown"), variant: "outline" },
  };
}

/** `artistPages` are the addresses of the artists with a page, so the header links only there. */
export function livePageView(
  series: LiveSeries,
  artistPages: readonly string[],
  t: LiveText,
  tc: FormerText,
) {
  const first = series.firstDate ? airDate(series.firstDate) : null;
  const last = series.lastDate ? airDate(series.lastDate) : null;
  return {
    title: t("live.title", { band: series.name }),
    artist: artistPages.includes(series.artistSlug)
      ? { href: artistPath(series.artistSlug), name: series.name }
      : null,
    facts: joined(
      t("units.concerts", { count: series.concerts }),
      t("live.known", { count: series.known }),
      t("units.songs", { count: series.songs }),
      first && last
        ? first === last
          ? t("live.playedOn", { date: first })
          : t("live.playedFrom", { first, last })
        : undefined,
    ),
    base: livePath(series.artistSlug),
    toRow: (concert: ConcertSummary) => concertRow(concert, series.artistSlug, t, tc),
    sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
    emptyText: t("live.empty"),
  };
}
