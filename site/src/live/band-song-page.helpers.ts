import type { FormerText } from "@/countries/names";
import { songFavoriteName } from "@/favorites/favorites.helpers";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined } from "@/list/rows";
import { keptConcerts } from "@/live/concert-filters.helpers";
import { type Pages, pageSets } from "@/live/concert-page.helpers";
import { concertRow, type LiveMessage } from "@/live/live-page.helpers";
import { isOwnSong, linkedArtists, liveScope } from "@/live/live-songs-page.helpers";
import type { BandSong, ConcertSummary, LiveSeries } from "@/live/queries";
import { EVERY_DATE } from "@/live/tours.helpers";
import type { DateRange } from "@/shared/date-range";
import { artistPath, bandSongPath, songPath } from "@/shared/urls";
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
  | "favorites.songName"
>;

/** The page of a song as one band played it live: whose song it is, how often and where in
 * a concert, and the concerts it was played at. */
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
  const sets = pageSets(pages);
  const aired = sets.songs.has(song.slug);
  const writers = own ? [] : linkedArtists(song, sets);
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
    image: song.coverUrl,
    radioHref: aired ? songPath(song.slug) : null,
    // Favorites name a song by its radio page, so only one that aired can be starred.
    favorite: aired ? ({ kind: "song", ref: song.slug } as const) : null,
    favoriteName: songFavoriteName(song, t),
    // Every date, so the cached list is one per song; the table keeps to the range asked for.
    scope: liveScope(band.id, EVERY_DATE),
    narrow: (rows: ConcertSummary[], range: DateRange) => keptConcerts(rows, range),
    base: bandSongPath(band.artistSlug, song.slug),
    toRow: (concert: ConcertSummary) => concertRow(concert, band.artistSlug, t, tc),
    sortLabels: { newest: t("table.sorts.newest"), oldest: t("table.sorts.oldest") },
    emptyText: t("bandSong.noConcerts"),
  };
}
