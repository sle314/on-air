import { photoCredit } from "@/artist/artist-photo.helpers";
import type { Artist, ArtistSong } from "@/artist/queries";
import { type FormerText, localCountryName } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { type RowMessage, songRow } from "@/list/rows";
import type { LiveSeries } from "@/live/queries";
import { livePath } from "@/shared/urls";
import { statsHref } from "@/stats/stats-query";

export function artistPageView({
  artist,
  songs,
  live,
  t,
  tc,
}: {
  artist: Artist;
  songs: ArtistSong[];
  /** The artist's concerts, when a band's setlists are loaded for them. */
  live?: LiveSeries;
  t: Translate<RowMessage>;
  tc: FormerText;
}) {
  return {
    credit: artist.photo && photoCredit(artist.photo),
    countries:
      artist.countries.length > 0
        ? artist.countries.map((code) => localCountryName(code, tc)).join(" · ")
        : null,
    airedOnce: artist.firstAired === artist.lastAired,
    liveHref: live ? livePath(artist.slug) : null,
    firstAired: airDate(artist.firstAired),
    lastAired: airDate(artist.lastAired),
    highlightsHref: artist.mainShow
      ? statsHref({ show: artist.mainShow, artist: artist.name, artistId: artist.id }, "highlights")
      : null,
    songRows: songs.map((song) => songRow(song, t)),
  };
}
