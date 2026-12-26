import type { Translate } from "@/i18n/index";
import type { BandAlbum } from "@/live/queries";
import { type Carried, pickedId } from "@/show/show-table.helpers";

/** The address parameter naming one of the band's albums. */
export const ALBUM_PARAM = "album";

export type AlbumText = Translate<"albums.label" | "albums.all" | "albums.option">;

/** A band tab's album filter: a picker of the albums it played something from, none when it
 * played none, and which recordings the album the address picks holds. */
export function albumFilterView(albums: BandAlbum[], t: AlbumText) {
  const played = albums.filter((album) => album.songs.some((song) => song.recordings.length > 0));
  return {
    pickers:
      played.length === 0
        ? []
        : [
            {
              param: ALBUM_PARAM,
              label: t("albums.label"),
              allText: t("albums.all"),
              options: played.map((album) => ({
                value: String(album.id),
                text: t("albums.option", {
                  title: album.title,
                  year: album.released?.slice(0, 4) ?? "none",
                  ep: String(album.kind === "ep"),
                }),
              })),
            },
          ],
    carry: [ALBUM_PARAM],
    /** Keeps only the rows whose recording is on the album the address picks, if any. */
    keep:
      (carried: Carried) =>
      <Row extends { recording: string | null }>(rows: Row[]): Row[] => {
        const id = pickedId(carried, ALBUM_PARAM, played);
        if (id === undefined) return rows;
        const album = played.find((one) => one.id === id);
        const recordings = new Set(album?.songs.flatMap((song) => song.recordings));
        return rows.filter((row) => row.recording !== null && recordings.has(row.recording));
      },
  };
}
