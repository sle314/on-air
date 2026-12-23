import type { ArtistShow, ArtistSong } from "@/artist/queries";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { joined, type RowMessage, songRow } from "@/list/rows";
import { showPath } from "@/shared/urls";

export type RadioPageText = Translate<
  RowMessage | "units.episodes" | "artist.playedOn" | "artist.playedFrom"
>;

/** Each show that aired the artist, the most played open: its counts, and the artist's songs
 * there, each opening to that show's episodes that played it. */
export function artistRadioPageView(
  shows: { show: ArtistShow; songs: ArtistSong[] }[],
  t: RadioPageText,
) {
  return {
    empty: shows.length === 0,
    shows: shows.map(({ show, songs }, index) => {
      const first = airDate(show.firstAired);
      const last = airDate(show.lastAired);
      return {
        key: `show-${show.id}`,
        open: index === 0,
        name: show.name,
        href: showPath(show.slug),
        facts: joined(
          t("units.plays", { count: show.plays }),
          t("units.songs", { count: show.songs }),
          t("units.episodes", { count: show.episodes }),
          first === last
            ? t("artist.playedOn", { date: first })
            : t("artist.playedFrom", { first, last }),
        ),
        rows: songs.map((song) => songRow(song, t, { show: show.id })),
      };
    }),
  };
}
