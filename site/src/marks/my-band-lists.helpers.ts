import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import {
  albumsCovered,
  BAND_LISTED,
  closers,
  type Debut,
  debuts,
  encores,
  longestSetlists,
  openers,
  type SongCount,
  setlistsOf,
  tourDebuts,
} from "@/live/band-highlights";
import {
  albumEntry,
  type BandEntry,
  type BandList,
  bandConcertEntry,
  bandSongEntry,
} from "@/live/band-highlights.helpers";
import { isOwnSong } from "@/live/live-songs-page.helpers";
import type { BandConcert, ConcertSummary } from "@/live/queries";
import type { SeenBand } from "@/marks/my-concerts";
import {
  atEveryConcert,
  type Find,
  findsHeard,
  type Heard,
  heardTogether,
  leastHeard,
  luckiest,
  rareLimit,
  rarelyPlayed,
  stillToCatch,
  toursSeen,
} from "@/marks/my-stats.helpers";
import { percentOf } from "@/stats/percent";
import type { SongStat } from "@/stats/queries";

type ListKey =
  | "heard"
  | "everyConcert"
  | "together"
  | "debuts"
  | "tourDebuts"
  | "rarities"
  | "luckiest"
  | "toCatch"
  | "albums"
  | "least"
  | "openers"
  | "closers"
  | "encores"
  | "covers"
  | "longest"
  | "tours";

type Key =
  | ListKey
  | `${ListKey}Note`
  | "pair"
  | "findCount"
  | "songCount"
  | "concertCount"
  | "albumHeard"
  | "ep";

export type MyListText = Translate<`myConcerts.${Key}`>;

const asFind = (debut: Debut): Find => ({
  concert: debut.concert,
  recording: debut.song.recording,
});

/** The ranked lists of the band the visitor saw, over their concerts of it; each may be empty. */
export function myBandLists({
  seen,
  concerts,
  heard,
  t,
}: {
  seen: SeenBand;
  /** The visitor's concerts of the band. */
  concerts: BandConcert[];
  heard: Heard[];
  t: MyListText;
}): BandList[] {
  const { band } = seen;
  const marked = new Set(concerts.map((concert) => concert.id));
  const heardRecordings = new Set(heard.map((found) => found.song.recording));
  const knownConcerts = concerts.filter((concert) => concert.songs > 0).length;
  const concertCount = (count: number) => t("myConcerts.concertCount", { count });
  const entry = (song: SongStat, value: string, detail?: string) =>
    bandSongEntry(band, song, value, detail ?? (isOwnSong(song, band) ? undefined : song.artist));
  const heardEntry = (found: Heard, detail?: string) =>
    entry(found.song, concertCount(found.concerts), detail);
  const counted = (found: SongCount[]) =>
    found.map(({ song, count }) => entry(song, concertCount(count)));
  const concertEntry = (concert: ConcertSummary, value: string) =>
    bandConcertEntry(band, concert, value);

  const setlists = setlistsOf(seen.plays);
  const mySetlists = setlistsOf(seen.plays.filter((play) => marked.has(play.concert)));
  const caughtDebuts = debuts(setlists, seen.songs).filter((debut) => marked.has(debut.concert));
  const tours = new Map(seen.concerts.map((concert) => [concert.id, concert.tour]));
  const caughtTourDebuts = tourDebuts(setlists, seen.songs, (id) => tours.get(id) ?? null).filter(
    (debut) => marked.has(debut.concert),
  );
  const limit = rareLimit(band.known);
  const rare = rarelyPlayed(seen.songs, heardRecordings, limit);
  const finds = [
    ...caughtDebuts.map(asFind),
    ...caughtTourDebuts.map(asFind),
    ...findsHeard(seen.plays, marked, new Set(rare.map((song) => song.recording))),
  ];
  const whole = (key: ListKey, entries: BandEntry[], note?: string): BandList => ({
    key,
    title: t(`myConcerts.${key}`),
    note: note ?? t(`myConcerts.${key}Note`),
    entries,
  });
  const list = (key: ListKey, entries: BandEntry[], note?: string) =>
    whole(key, entries.slice(0, BAND_LISTED), note);

  return [
    list(
      "heard",
      heard.map((found) => heardEntry(found)),
    ),
    list(
      "everyConcert",
      atEveryConcert(heard, knownConcerts).map((found) => heardEntry(found)),
    ),
    list(
      "together",
      heardTogether(seen.plays, marked, seen.songs).map((pair) => ({
        key: `${pair.first.recording}|${pair.second.recording}`,
        href: null,
        name: t("myConcerts.pair", { first: pair.first.title, second: pair.second.title }),
        value: concertCount(pair.concerts),
      })),
    ),
    list(
      "debuts",
      caughtDebuts.map((debut) => entry(debut.song, airDate(debut.date))),
    ),
    list(
      "tourDebuts",
      caughtTourDebuts.map((debut) => ({
        ...entry(debut.song, airDate(debut.date), debut.tour),
        key: `${debut.tour}|${debut.song.recording}`,
      })),
    ),
    list(
      "rarities",
      rare.map((song) => entry(song, concertCount(song.episodes))),
      t("myConcerts.raritiesNote", { count: limit }),
    ),
    list(
      "luckiest",
      luckiest(concerts, finds, knownConcerts).map(({ concert, finds: count }) =>
        concertEntry(concert, t("myConcerts.findCount", { count })),
      ),
    ),
    whole(
      "toCatch",
      stillToCatch(seen.songs, heardRecordings).map((song) =>
        entry(song, concertCount(song.episodes)),
      ),
    ),
    whole(
      "albums",
      albumsCovered(seen.albums, heardRecordings).map(({ album, covered }) =>
        albumEntry(
          album,
          t("myConcerts.albumHeard", {
            heard: covered,
            total: album.songs.length,
            ...percentOf(covered / album.songs.length),
          }),
          t("myConcerts.ep"),
        ),
      ),
    ),
    list(
      "least",
      leastHeard(heard, knownConcerts).map((found) => heardEntry(found)),
    ),
    list("openers", counted(openers(mySetlists, seen.songs))),
    list("closers", counted(closers(mySetlists, seen.songs))),
    list("encores", counted(encores(mySetlists, seen.songs))),
    list(
      "covers",
      heard.filter((found) => !isOwnSong(found.song, band)).map((found) => heardEntry(found)),
    ),
    list(
      "longest",
      longestSetlists(concerts).map((concert) =>
        concertEntry(concert, t("myConcerts.songCount", { count: concert.songs })),
      ),
    ),
    list(
      "tours",
      toursSeen(concerts).map((tour) => ({
        key: tour.name,
        href: null,
        name: tour.name,
        value: concertCount(tour.concerts),
      })),
    ),
  ].filter((found) => found.entries.length > 0);
}
