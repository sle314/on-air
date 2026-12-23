import { ANY_SONG, type ChildScope } from "@/db/scope";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type ListRow } from "@/list/rows";
import { type PageSets, type Pages, pageSets } from "@/live/concert-page.helpers";
import type { LiveSeries } from "@/live/queries";
import type { DateRange } from "@/shared/date-range";
import { artistPath, artistSongsPath, songPath } from "@/shared/urls";
import type { SongStat } from "@/stats/queries";

export type LiveSongText = Translate<
  | "units.plays"
  | "live.lastPlayed"
  | "live.noSongs"
  | "concert.cover"
  | "table.byArtist"
  | `table.sorts.${"plays" | "recent" | "title" | "artist"}`
>;

/** What a band's song rows open to: its concerts within the table's dates. */
export const liveScope = (series: number, range: DateRange): ChildScope => ({
  series,
  ...(range.from ? { from: range.from } : {}),
  ...(range.to ? { to: range.to } : {}),
  ...ANY_SONG,
});

/** A song the band played, opening to the concerts it was played at. Its own songs name no
 * artist; a cover names whose song it is. Links go only to pages that exist. */
export function liveSongRow(
  song: SongStat,
  band: LiveSeries,
  pages: PageSets,
  t: LiveSongText,
  scope: ChildScope,
): ListRow {
  // A song credited to no linked artist is the band's own when its credit is the band's name.
  const own =
    song.artists.length > 0
      ? song.artists.some((artist) => artist.slug === band.artistSlug)
      : song.artist === band.name;
  const linked = own
    ? []
    : song.artists
        .filter((artist) => pages.artists.has(artist.slug))
        .map((artist) => ({ href: artistPath(artist.slug), name: artist.name }));
  return {
    key: `song-${song.trackId}`,
    href: pages.songs.has(song.slug) ? songPath(song.slug) : undefined,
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
  };
}

/** The table of every song a band played, on its artist's Songs tab. */
export function liveSongsPageView(band: LiveSeries, pages: Pages, t: LiveSongText) {
  const sets = pageSets(pages);
  return {
    base: artistSongsPath(band.artistSlug),
    toRow: (song: SongStat, range: DateRange) =>
      liveSongRow(song, band, sets, t, liveScope(band.id, range)),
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
