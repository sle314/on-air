import { MINE_HEADING } from "@/account/mine.helpers";
import type { FormerText } from "@/countries/names";
import type { Translate } from "@/i18n/index";
import {
  artistRow,
  episodeRow,
  type ListRow,
  type RowMessage,
  showRow,
  songRow,
} from "@/list/rows";
import { bandConcertRow, bandRow } from "@/live/live-index-page.helpers";
import type { LiveText } from "@/live/live-page.helpers";
import { type DeleteAccountText, deleteAccountLabels } from "@/marks/delete-account.helpers";
import type { FavoriteArtist, FavoriteLists } from "@/marks/my-favorites.helpers";
import { LIVE_PATH, SHOWS_PATH } from "@/shared/urls";

const SECTIONS = ["songs", "artists", "shows", "episodes", "concerts"] as const;
type Section = (typeof SECTIONS)[number];

type MyFavoritesText = Translate<`favorites.${Section}`> &
  Translate<RowMessage> &
  LiveText &
  DeleteAccountText;

/** Where an empty list sends the visitor to find something to star. */
export const FIND_FAVORITES = { radio: SHOWS_PATH, live: LIVE_PATH } as const;

const headingId = (section: Section) => `favorites-${section}`;

/** Where focus goes when the row that had it is removed: the first list still there, else
 * the page. */
export const FOCUS_AFTER_REMOVE = [...SECTIONS.map(headingId), MINE_HEADING];

/** Opens nothing; each row leads to its page. Among radio and live favorites, an artist
 * opening to its radio plays alone would read as all there is. */
const asFavorite = (row: ListRow): ListRow => ({
  ...row,
  node: undefined,
  favorite: row.favorite ? { ...row.favorite, remove: true } : undefined,
});

function artistOrBandRow(favorite: FavoriteArtist, t: MyFavoritesText): ListRow {
  return favorite.kind === "artist"
    ? artistRow({ ...favorite.artist, lastPlayed: favorite.lastPlayed }, t)
    : bandRow(favorite.band, t);
}

function rowsOf(
  lists: FavoriteLists,
  section: Section,
  t: MyFavoritesText,
  tc: FormerText,
): ListRow[] {
  switch (section) {
    case "songs":
      return lists.songs.map((song) => songRow(song, t));
    case "artists":
      return lists.artists.map((artist) => artistOrBandRow(artist, t));
    case "shows":
      return lists.shows.map((show) => showRow(show, t));
    case "episodes":
      return lists.episodes.map((episode) => episodeRow(episode, t));
    case "concerts":
      // Marking a concert belongs on My concerts, not here.
      return lists.concerts.map((concert) => ({
        ...bandConcertRow(concert, t, tc),
        concert: undefined,
      }));
  }
}

/** The visitor's favorites as one list per kind that has any, each row with "Remove". */
export function myFavoritesView(lists: FavoriteLists, t: MyFavoritesText, tc: FormerText) {
  const sections = SECTIONS.flatMap((section) => {
    const rows = rowsOf(lists, section, t, tc).map(asFavorite);
    return rows.length > 0
      ? [{ key: section, headingId: headingId(section), title: t(`favorites.${section}`), rows }]
      : [];
  });
  return { sections, empty: sections.length === 0, deleteLabels: deleteAccountLabels(t) };
}
