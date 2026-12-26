import { locale } from "@/i18n/index";
import type { BandAlbum, ConcertSummary, SetlistPlay } from "@/live/queries";
import { tally } from "@/shared/count";
import { yearOf } from "@/shared/dates";
import type { SongStat } from "@/stats/queries";

/** The most entries a band highlight lists. */
export const BAND_LISTED = 50;

/** A song and how many concerts, or plays, a highlight counts for it. */
export interface SongCount {
  song: SongStat;
  count: number;
}

/** The longest run of concerts a song sat out before it came back. */
export interface SongGap {
  song: SongStat;
  /** Concerts with a known setlist played without it in between. */
  missed: number;
  /** The concert before the gap and the one it came back at. */
  from: string;
  to: string;
}

export interface Debut {
  song: SongStat;
  date: string;
  concert: number;
}

/** A song's first play on a tour, after it was first played before that tour. */
export interface TourDebut extends Debut {
  tour: string;
}

export interface PlaceCount {
  key: string;
  name: string;
  country: string | null;
  concerts: number;
}

export interface YearCount {
  year: number;
  count: number;
}

type Setlist = SetlistPlay[];

/** The plays grouped by concert, concerts in the order they were played. */
export function setlistsOf(plays: SetlistPlay[]): Setlist[] {
  const byConcert = new Map<number, Setlist>();
  for (const play of plays) {
    const setlist = byConcert.get(play.concert);
    if (setlist) setlist.push(play);
    else byConcert.set(play.concert, [play]);
  }
  return [...byConcert.values()];
}

const byCount = (a: SongCount, b: SongCount) =>
  b.count - a.count ||
  b.song.plays - a.song.plays ||
  a.song.title.localeCompare(b.song.title, locale) ||
  a.song.recording.localeCompare(b.song.recording);

function ranked(counts: Map<string, number>, songs: Map<string, SongStat>): SongCount[] {
  return [...counts]
    .flatMap(([recording, count]) => {
      const song = songs.get(recording);
      return song ? [{ song, count }] : [];
    })
    .toSorted(byCount)
    .slice(0, BAND_LISTED);
}

function counted(recordings: string[], songs: Map<string, SongStat>): SongCount[] {
  const counts = new Map<string, number>();
  for (const recording of recordings) tally(counts, recording);
  return ranked(counts, songs);
}

const songsByRecording = (songs: SongStat[]) =>
  new Map(songs.map((song) => [song.recording, song]));

/** The likeliest setlist: as many songs as the middle setlist holds, those played at the most
 * concerts, each placed where it usually came in its setlists. */
export function typicalSet(setlists: Setlist[], songs: SongStat[]): SongCount[] {
  const known = songsByRecording(songs);
  const lengths = setlists.map((setlist) => setlist.length).toSorted((a, b) => a - b);
  const length = lengths[Math.floor(lengths.length / 2)] ?? 0;
  const counts = new Map<string, number>();
  const places = new Map<string, number>();
  for (const setlist of setlists) {
    const last = Math.max(setlist.length - 1, 1);
    const seen = new Set<string>();
    setlist.forEach((play, index) => {
      if (seen.has(play.recording)) return;
      seen.add(play.recording);
      tally(counts, play.recording);
      tally(places, play.recording, index / last);
    });
  }
  const usualPlace = ({ song, count }: SongCount) => (places.get(song.recording) ?? 0) / count;
  return [...counts]
    .flatMap(([recording, count]) => {
      const song = known.get(recording);
      return song ? [{ song, count }] : [];
    })
    .toSorted(byCount)
    .slice(0, length)
    .toSorted((a, b) => usualPlace(a) - usualPlace(b) || byCount(a, b));
}

/** Where in a setlist a song can come: anywhere, first, last, last before the encore of a
 * concert that had one, or in the encore. */
export const SLOTS = {
  played: (setlist: Setlist) => setlist,
  opened: (setlist: Setlist) => setlist.slice(0, 1),
  closed: (setlist: Setlist) => setlist.slice(-1),
  mainClosed: (setlist: Setlist) =>
    setlist.some((play) => play.encore) ? setlist.filter((play) => !play.encore).slice(-1) : [],
  encore: (setlist: Setlist) => setlist.filter((play) => play.encore),
} satisfies Record<string, (setlist: Setlist) => SetlistPlay[]>;
export type Slot = keyof typeof SLOTS;

const inSlot = (slot: Slot) => (setlists: Setlist[], songs: SongStat[]) =>
  counted(
    setlists.flatMap((setlist) => SLOTS[slot](setlist).map((play) => play.recording)),
    songsByRecording(songs),
  );

/** Songs by how many concerts they opened. */
export const openers = inSlot("opened");
/** Songs by how many concerts they ended, encores included. */
export const closers = inSlot("closed");
/** Songs by how many concerts' main sets they ended, of the concerts that had an encore. */
export const mainSetClosers = inSlot("mainClosed");
/** Songs by how often they were played in an encore. */
export const encores = inSlot("encore");

/** The concerts where a song came in the slot. */
export const concertsInSlot = (setlists: Setlist[], slot: Slot, recording: string) =>
  setlists.flatMap((setlist) =>
    SLOTS[slot](setlist)
      .filter((play) => play.recording === recording)
      .slice(0, 1)
      .map((play) => play.concert),
  );

/** Each song's first known play, the latest concert first. */
export function debuts(setlists: Setlist[], songs: SongStat[]): Debut[] {
  const known = songsByRecording(songs);
  const first = new Map<string, Debut>();
  for (const setlist of setlists) {
    for (const play of setlist) {
      const song = known.get(play.recording);
      if (song && !first.has(play.recording)) {
        first.set(play.recording, { song, date: play.date, concert: play.concert });
      }
    }
  }
  // Stable, so songs that came in at one concert keep the order they were played in.
  return [...first.values()].toSorted((a, b) => b.date.localeCompare(a.date));
}

/** Each song's first play on each tour, when the song had been played before, the latest
 * concert first; a song's very first play is a debut, not a tour debut. */
export function tourDebuts(
  setlists: Setlist[],
  songs: SongStat[],
  tourOf: (concert: number) => string | null,
): TourDebut[] {
  const known = songsByRecording(songs);
  const played = new Set<string>();
  const onTour = new Set<string>();
  const found: TourDebut[] = [];
  for (const setlist of setlists) {
    for (const play of setlist) {
      const song = known.get(play.recording);
      const tour = tourOf(play.concert);
      const key = `${tour}|${play.recording}`;
      if (song && tour !== null && !onTour.has(key)) {
        onTour.add(key);
        if (played.has(play.recording)) {
          found.push({ song, date: play.date, concert: play.concert, tour });
        }
      }
      played.add(play.recording);
    }
  }
  return found.toSorted((a, b) => b.date.localeCompare(a.date));
}

/** How many songs were first played each year, from the first year to the last. */
export function debutsPerYear(found: Debut[]): YearCount[] {
  return perYear(found.map((debut) => debut.date));
}

/** How many concerts were played each year, from the first year to the last. */
export function concertsPerYear(concerts: ConcertSummary[]): YearCount[] {
  return perYear(concerts.map((concert) => concert.date));
}

function perYear(dates: string[]): YearCount[] {
  const counts = new Map<number, number>();
  for (const date of dates) tally(counts, yearOf(date));
  if (counts.size === 0) return [];
  const years = [...counts.keys()];
  const found: YearCount[] = [];
  for (let year = Math.min(...years); year <= Math.max(...years); year++) {
    found.push({ year, count: counts.get(year) ?? 0 });
  }
  return found;
}

/** Songs played at only one concert, the latest first. */
export function rarities(songs: SongStat[]): SongStat[] {
  return songs
    .filter((song) => song.episodes === 1)
    .toSorted(
      (a, b) => b.lastAired.localeCompare(a.lastAired) || a.title.localeCompare(b.title, locale),
    )
    .slice(0, BAND_LISTED);
}

/** Each song's longest gap between two concerts it was played at, counted in concerts with a
 * known setlist that went without it; the longest first. */
export function gaps(setlists: Setlist[], songs: SongStat[]): SongGap[] {
  const known = songsByRecording(songs);
  const last = new Map<string, { index: number; date: string }>();
  const longest = new Map<string, SongGap>();
  setlists.forEach((setlist, index) => {
    const date = setlist[0]?.date ?? "";
    for (const recording of new Set(setlist.map((play) => play.recording))) {
      const before = last.get(recording);
      const song = known.get(recording);
      const missed = before ? index - before.index - 1 : 0;
      if (song && before && missed > (longest.get(recording)?.missed ?? 0)) {
        longest.set(recording, { song, missed, from: before.date, to: date });
      }
      last.set(recording, { index, date });
    }
  });
  return [...longest.values()]
    .toSorted(
      (a, b) =>
        b.missed - a.missed ||
        b.to.localeCompare(a.to) ||
        a.song.recording.localeCompare(b.song.recording),
    )
    .slice(0, BAND_LISTED);
}

/** Covers, by how often they were played. */
export function covers(songs: SongStat[], isOwn: (song: SongStat) => boolean): SongStat[] {
  return songs
    .filter((song) => !isOwn(song))
    .toSorted((a, b) => b.plays - a.plays || a.title.localeCompare(b.title, locale))
    .slice(0, BAND_LISTED);
}

/** Concerts with the most songs counted. */
export function longestSetlists(concerts: ConcertSummary[]): ConcertSummary[] {
  return concerts
    .filter((concert) => concert.songs > 0)
    .toSorted((a, b) => b.songs - a.songs || b.date.localeCompare(a.date))
    .slice(0, BAND_LISTED);
}

/** Places by how many concerts were played there, the most first. */
export function places(
  concerts: ConcertSummary[],
  placeOf: (concert: ConcertSummary) => { key: string; name: string } | null,
): PlaceCount[] {
  const found = new Map<string, PlaceCount>();
  for (const concert of concerts) {
    const place = placeOf(concert);
    if (!place) continue;
    const known = found.get(place.key);
    if (known) known.concerts++;
    else found.set(place.key, { ...place, country: concert.country, concerts: 1 });
  }
  return [...found.values()]
    .toSorted((a, b) => b.concerts - a.concerts || a.name.localeCompare(b.name, locale))
    .slice(0, BAND_LISTED);
}

export const countryOf = (concert: ConcertSummary) =>
  concert.country ? { key: concert.country, name: concert.country } : null;

export const cityOf = (concert: ConcertSummary) =>
  concert.city ? { key: `${concert.country ?? ""}|${concert.city}`, name: concert.city } : null;

export const venueOf = (concert: ConcertSummary) =>
  concert.venue
    ? {
        key: `${concert.country ?? ""}|${concert.city ?? ""}|${concert.venue}`,
        name: concert.venue,
      }
    : null;

/** How a concert's country, city or venue is found, keyed as `places` counts them. */
export const PLACES = { country: countryOf, city: cityOf, venue: venueOf };
export type PlaceField = keyof typeof PLACES;

/** Each album with songs, oldest first, with how many of them are among `recordings`: a song
 * counts when any of the band's recordings of it is. */
export function albumsCovered(albums: BandAlbum[], recordings: Set<string>) {
  return albums
    .filter((album) => album.songs.length > 0)
    .map((album) => ({
      album,
      covered: album.songs.filter((song) => song.recordings.some((r) => recordings.has(r))).length,
    }));
}
