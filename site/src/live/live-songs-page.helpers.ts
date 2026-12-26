import { ANY_SONG, type ChildScope } from "@/db/scope";
import type { SongSummary } from "@/db/sql";
import { songFavorite } from "@/favorites/favorites.helpers";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { type AlbumText, albumFilterView } from "@/live/albums.helpers";
import { type PageSets, type Pages, pageSets } from "@/live/concert-page.helpers";
import type { BandAlbum, LiveSeries, Tour } from "@/live/queries";
import { type TourText, tourFilterView } from "@/live/tours.helpers";
import type { DateRange } from "@/shared/date-range";
import { artistPath, artistSongsPath, bandSongPath } from "@/shared/urls";
import type { Carried } from "@/show/show-table.helpers";
import type { SongStat } from "@/stats/queries";

export type LiveSongText = Translate<
  | "units.plays"
  | "live.lastPlayed"
  | "live.noSongs"
  | "concert.cover"
  | "favorites.songName"
  | "table.byArtist"
  | `table.sorts.${"plays" | "recent" | "title" | "artist"}`
>;

/** What a band's song rows count and open to: its concerts within the table's dates and,
 * when one is picked, its tour. */
export const liveScope = (series: number, range: DateRange, tour?: number): ChildScope => ({
  series,
  ...(range.from ? { from: range.from } : {}),
  ...(range.to ? { to: range.to } : {}),
  ...(tour === undefined ? {} : { tour }),
  ...ANY_SONG,
});

/** Whether a song is the band's own: a song credited to no linked artist is when its credit
 * is the band's name. */
export function isOwnSong(song: SongSummary, band: LiveSeries): boolean {
  return song.artists.length > 0
    ? song.artists.some((artist) => artist.slug === band.artistSlug)
    : song.artist === band.name;
}

/** A song's credited artists that have a page, linked. */
export function linkedArtists(song: SongSummary, pages: PageSets) {
  return song.artists
    .filter((artist) => pages.artists.has(artist.slug))
    .map((artist) => ({ href: artistPath(artist.slug), name: artist.name }));
}

/** A song the band played, opening to the concerts it was played at. Its own songs name no
 * artist; a cover names whose song it is. Links go only to pages that exist. */
export function liveSongRow(
  song: SongStat,
  band: LiveSeries,
  pages: PageSets,
  t: LiveSongText,
  scope: ChildScope,
): ListRow {
  const own = isOwnSong(song, band);
  const linked = own ? [] : linkedArtists(song, pages);
  return {
    key: `song-${song.trackId}`,
    href: bandSongPath(band.artistSlug, song.slug),
    title: song.title,
    artists: linked.length > 0 ? linked : undefined,
    detail: joined(
      song.edition ?? undefined,
      own || linked.length > 0 ? undefined : song.artist,
      t("live.lastPlayed", { date: airDate(song.lastAired) }),
    ),
    count: t("units.plays", { count: song.plays }),
    image: song.coverUrl,
    badge: own ? undefined : { text: t("concert.cover"), variant: "outline" },
    node: { kind: "song", id: song.trackId, scope },
    favorite: songFavorite(song, t),
  };
}

/** The table of every song a band played, on its artist's Songs tab. */
export function liveSongsPageView(
  band: LiveSeries,
  pages: Pages,
  tours: Tour[],
  albums: BandAlbum[],
  t: LiveSongText & TourText & AlbumText,
) {
  const sets = pageSets(pages);
  const filter = tourFilterView(tours, t);
  const album = albumFilterView(albums, t);
  const scope = (range: DateRange, carried: Carried) =>
    liveScope(band.id, range, filter.tourOf(carried));
  return {
    pickers: [...filter.pickers, ...album.pickers],
    carry: [...filter.carry, ...album.carry],
    keepAlbum: album.keep,
    scope,
    base: artistSongsPath(band.artistSlug),
    toRow: (song: SongStat, range: DateRange, carried: Carried) =>
      liveSongRow(song, band, sets, t, scope(range, carried)),
    emptyText: t("live.noSongs"),
    sortLabels: {
      plays: t("table.sorts.plays"),
      recent: t("table.sorts.recent"),
      title: t("table.sorts.title"),
      artist: t("table.sorts.artist"),
    },
    letterLabel: t("table.byArtist"),
  };
}
