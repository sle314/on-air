import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import { type PageSets, type Pages, pageSets } from "@/live/concert-page.helpers";
import { concertRow, type LiveText } from "@/live/concerts.helpers";
import { type LiveSongText, liveScope, liveSongRow } from "@/live/live-songs-page.helpers";
import type { ConcertSummary, LiveSeries } from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";
import { artistConcertsPath, artistPath, artistSongsPath } from "@/shared/urls";
import type { SongStat } from "@/stats/queries";

export type BandOverviewText = LiveText &
  LiveSongText &
  Translate<
    | "live.topSongs"
    | "live.allSongs"
    | "live.latestConcerts"
    | "live.allConcerts"
    | "live.noSongs"
    | "table.pagesOf"
  >;

/** A band's overview, as a show's: its most played songs and latest concerts, each a page at
 * a time with a link to all of them. */
export function bandOverviewView(
  band: LiveSeries,
  songs: SongStat[],
  pages: Pages,
  t: BandOverviewText,
  tc: FormerText,
) {
  const sets: PageSets = pageSets(pages);
  const scope = liveScope(band.id, EVERY_DATE);
  const songsTitle = t("live.topSongs");
  const concertsTitle = t("live.latestConcerts");
  return {
    base: artistPath(band.artistSlug),
    songs: {
      title: songsTitle,
      all: { href: artistSongsPath(band.artistSlug), text: t("live.allSongs") },
      pagesLabel: t("table.pagesOf", { list: songsTitle }),
      noSongs: songs.length === 0,
      emptyText: t("live.noSongs"),
      toRow: (song: SongStat) => liveSongRow(song, band, sets, t, scope),
    },
    concerts: {
      title: concertsTitle,
      all: { href: artistConcertsPath(band.artistSlug), text: t("live.allConcerts") },
      pagesLabel: t("table.pagesOf", { list: concertsTitle }),
      toRow: (concert: ConcertSummary) => concertRow(concert, band.artistSlug, t, tc),
    },
  };
}
