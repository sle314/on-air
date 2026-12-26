import { airDate } from "@/i18n/format";
import { concertsInSlot, debuts, PLACES, setlistsOf } from "@/live/band-highlights";
import { placeOfConcert } from "@/live/band-highlights.helpers";
import type { BandPanelSubject } from "@/live/band-panel-request";
import { CONCERT_TABLE } from "@/live/concerts.helpers";
import { isOwnSong } from "@/live/live-songs-page.helpers";
import type { ConcertSummary, LiveSeries, SetlistPlay } from "@/live/queries";
import { yearOf } from "@/shared/dates";
import { bandSongPath, concertPath } from "@/shared/urls";
import type { PanelRow } from "@/stats/panel-row";
import type { SongStat } from "@/stats/queries";

/** What a band highlights popover lists, from the concerts, plays and songs its filters kept:
 * concerts newest first, or songs by when they were first played. */
export function bandPanelRows(
  band: LiveSeries,
  subject: BandPanelSubject,
  {
    concerts,
    plays,
    songs,
  }: { concerts: ConcertSummary[]; plays: SetlistPlay[]; songs: SongStat[] },
): PanelRow[] {
  if (subject.panel === "debut") {
    return debuts(setlistsOf(plays), songs)
      .filter((debut) => yearOf(debut.date) === subject.year)
      .map(({ song, date }) => ({
        key: song.recording,
        kind: "song",
        href: bandSongPath(band.artistSlug, song.slug),
        text: song.title,
        byline: isOwnSong(song, band) ? undefined : song.artist,
        value: airDate(date),
      }));
  }
  return concerts
    .filter(concertsOf(subject, plays))
    .toSorted(CONCERT_TABLE.order.newest)
    .map((concert) => ({
      key: String(concert.id),
      kind: "episode",
      href: concertPath(band.artistSlug, concert.id, concert.date, concert.city),
      text: airDate(concert.date),
      hint: placeOfConcert(concert),
      value: concert.city ?? undefined,
    }));
}

function concertsOf(
  subject: Exclude<BandPanelSubject, { panel: "debut" }>,
  plays: SetlistPlay[],
): (concert: ConcertSummary) => boolean {
  switch (subject.panel) {
    case "year":
      return (concert) => yearOf(concert.date) === subject.year;
    case "place":
      return (concert) => PLACES[subject.of](concert)?.key === subject.key;
    case "slot": {
      const ids = new Set(concertsInSlot(setlistsOf(plays), subject.slot, subject.rec));
      return (concert) => ids.has(concert.id);
    }
  }
}
