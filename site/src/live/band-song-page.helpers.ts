import type { FormerText } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined } from "@/list/rows";
import { keptConcerts, WENT_PARAM } from "@/live/concert-filters.helpers";
import { type Pages, pageSets } from "@/live/concert-page.helpers";
import { concertRow, type LiveMessage } from "@/live/concerts.helpers";
import { isOwnSong, linkedArtists, liveScope } from "@/live/live-songs-page.helpers";
import type { BandSong, ConcertSummary, LivePerformance, LiveSeries } from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";
import type { DateRange } from "@/shared/date-range";
import type { SwitchChoice } from "@/shared/switch-links";
import {
  artistPath,
  firstParam,
  type SearchParams,
  SONG_BAND_PARAM,
  songPath,
} from "@/shared/urls";
import { percentOf } from "@/stats/percent";

export type BandSongText = Translate<
  | LiveMessage
  | "units.plays"
  | "bandSong.writtenBy"
  | "bandSong.share"
  | "bandSong.opened"
  | "bandSong.closed"
  | "bandSong.encores"
  | "bandSong.noConcerts"
  | "bandSong.playedBy"
>;

/** The band a song's page opens at: the one the address names, else the one that played it
 * most. */
export function chosenPerformance(
  raw: SearchParams,
  performances: LivePerformance[],
): LivePerformance | undefined {
  const slug = firstParam(raw, SONG_BAND_PARAM);
  return performances.find((one) => one.artistSlug === slug) ?? performances[0];
}

/** A switch between the bands that played the song, when more than one did. */
export function bandSwitch(
  performances: LivePerformance[],
  chosen: LivePerformance,
  t: BandSongText,
): { label: string; choices: SwitchChoice[] } | null {
  if (performances.length < 2) return null;
  return {
    label: t("bandSong.playedBy"),
    choices: performances.map((one) => ({
      key: one.artistSlug,
      icon: "live",
      text: one.bandName,
      href: `${songPath(one.songSlug)}?${new URLSearchParams({ [SONG_BAND_PARAM]: one.artistSlug })}`,
      current: one === chosen,
    })),
  };
}

/** How one band played a song, on the song's page: whose song it is, how often and where in a
 * concert, and the concerts it was played at. */
export function bandSongPageView({
  band,
  song,
  pages,
  t,
  tc,
}: {
  band: LiveSeries;
  song: BandSong;
  pages: Pages;
  t: BandSongText;
  tc: FormerText;
}) {
  const own = isOwnSong(song, band);
  const writers = own ? [] : linkedArtists(song, pageSets(pages));
  const first = airDate(song.firstPlayed);
  const last = airDate(song.lastPlayed);
  return {
    band: { href: artistPath(band.artistSlug), name: band.name },
    title: song.title,
    writtenBy: own ? null : t("bandSong.writtenBy"),
    writers,
    // A cover by an artist with no page names them as written.
    writerName: own || writers.length > 0 ? null : song.artist,
    facts: joined(
      t("units.plays", { count: song.plays }),
      t("units.concerts", { count: song.concerts }),
      band.known > 0 ? t("bandSong.share", percentOf(song.concerts / band.known)) : undefined,
      first === last ? t("live.playedOn", { date: first }) : t("live.playedFrom", { first, last }),
    ),
    roles: joined(
      song.opened > 0 ? t("bandSong.opened", { count: song.opened }) : undefined,
      song.closed > 0 ? t("bandSong.closed", { count: song.closed }) : undefined,
      song.encores > 0 ? t("bandSong.encores", { count: song.encores }) : undefined,
    ),
    // Every date, so the cached list is one per song; the table keeps to the range asked for.
    scope: liveScope(band.id, EVERY_DATE),
    carry: [WENT_PARAM, SONG_BAND_PARAM],
    narrow: (rows: ConcertSummary[], range: DateRange) => keptConcerts(rows, range),
    base: songPath(song.slug),
    toRow: (concert: ConcertSummary) => concertRow(concert, band.artistSlug, t, tc),
    sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
    emptyText: t("bandSong.noConcerts"),
  };
}
