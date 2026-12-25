import { MINE_HEADING } from "@/account/mine.helpers";
import type { FormerText } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { locale } from "@/i18n/index";
import type { ListRow } from "@/list/rows";
import { BAND_LISTED, debuts, setlistsOf, tourDebuts } from "@/live/band-highlights";
import type { BandEntry, BandList } from "@/live/band-highlights.helpers";
import { BAND_PARAM } from "@/live/live-index-page.helpers";
import { concertRow, type LiveText } from "@/live/live-page.helpers";
import type { BandConcert, LiveSeries } from "@/live/queries";
import { type DeleteAccountText, deleteAccountLabels } from "@/marks/delete-account.helpers";
import type { MyConcerts, SeenBand } from "@/marks/my-concerts";
import { artistPath, bandSongPath, LIVE_PATH } from "@/shared/urls";
import type { Figure } from "@/stats/highlight-layout.helpers";
import type { SongStat } from "@/stats/queries";

type Key =
  | "glance"
  | "concerts"
  | "songs"
  | "countries"
  | "cities"
  | "heard"
  | "heardNote"
  | "debuts"
  | "debutsNote"
  | "tourDebuts"
  | "tourDebutsNote"
  | "rarities"
  | "raritiesNote"
  | "yours"
  | "add"
  | "concertCount"
  | "empty"
  | "bandLabel"
  | "bandOption"
  | "noSetlists";

export type MyConcertsText = Translate<`myConcerts.${Key}`> & LiveText & DeleteAccountText;

const YOURS_HEADING = "your-concerts";

/** Where focus goes when the row that had it is unmarked away: the list, or the page once the
 * list is gone. */
export const FOCUS_AFTER_UNMARK = [YOURS_HEADING, MINE_HEADING] as const;
// More than a screenful of concerts waits for "Show all".
const YOURS_SHOWN = 20;

export interface MarkedBand {
  band: LiveSeries;
  count: number;
}

/** The bands the visitor marked a concert of, the most marked first. */
export function markedBands(series: LiveSeries[], concerts: BandConcert[]): MarkedBand[] {
  const counts = new Map<number, number>();
  for (const concert of concerts) {
    counts.set(concert.seriesId, (counts.get(concert.seriesId) ?? 0) + 1);
  }
  return series
    .flatMap((band) => {
      const count = counts.get(band.id);
      return count ? [{ band, count }] : [];
    })
    .toSorted((a, b) => b.count - a.count || a.band.name.localeCompare(b.band.name, locale));
}

/** The band the address names exactly as its option value does, else the most marked. */
export function pickedBand(bands: MarkedBand[], requested: string | null): MarkedBand | null {
  return bands.find((marked) => String(marked.band.id) === requested) ?? bands[0] ?? null;
}

export type PickedMarks = Omit<MyConcerts, "picked"> & { picked: LiveSeries | null };

/** The visitor's marked concerts kept to one band, with every marked band to pick from. */
export function pickFromMarks(
  series: LiveSeries[],
  concerts: BandConcert[],
  requested: string | null,
): PickedMarks {
  const bands = markedBands(series, concerts);
  const picked = pickedBand(bands, requested)?.band ?? null;
  return {
    pickedConcerts: concerts.filter((concert) => concert.seriesId === picked?.id),
    bands,
    picked,
  };
}

interface Heard {
  song: SongStat;
  concerts: number;
}

/** My concerts: the picked band's part (figures, then ranked lists, each only when it has
 * something to say), null with no marks, and the add and delete links below it. */
export function myConcertsView({
  mine,
  t,
  tc,
}: {
  mine: MyConcerts;
  t: MyConcertsText;
  tc: FormerText;
}) {
  const { picked } = mine;
  const common = {
    deleteLabels: deleteAccountLabels(t),
    add: { href: LIVE_PATH, text: t("myConcerts.add") },
    emptyText: t("myConcerts.empty"),
  };
  if (!picked) return { ...common, band: null };
  return { ...common, band: bandView(mine, picked, t, tc) };
}

export type MarkedBandView = ReturnType<typeof bandView>;

function bandView(mine: MyConcerts, seen: SeenBand, t: MyConcertsText, tc: FormerText) {
  const { pickedConcerts: concerts, bands } = mine;
  const { band } = seen;
  const marked = new Set(concerts.map((concert) => concert.id));
  const heard = heardSongs(seen, marked);
  const heardRecordings = new Set(heard.map((found) => found.song.recording));
  const entry = (song: SongStat, value: string, detail?: string): BandEntry => ({
    key: song.recording,
    href: bandSongPath(band.artistSlug, song.slug),
    name: song.title,
    detail,
    value,
  });
  const setlists = setlistsOf(seen.plays);
  const caughtDebuts = debuts(setlists, seen.songs)
    .filter((debut) => marked.has(debut.concert))
    .map((debut) => entry(debut.song, airDate(debut.date)));
  const tours = new Map(seen.concerts.map((concert) => [concert.id, concert.tour]));
  const caughtTourDebuts = tourDebuts(setlists, seen.songs, (id) => tours.get(id) ?? null)
    .filter((debut) => marked.has(debut.concert))
    .map((debut) => ({
      ...entry(debut.song, airDate(debut.date), debut.tour),
      key: `${debut.tour}|${debut.song.recording}`,
    }));
  // Played at one concert in all, and that one is the visitor's.
  const caughtRarities = seen.songs
    .filter((song) => song.episodes === 1 && heardRecordings.has(song.recording))
    .toSorted((a, b) => b.lastAired.localeCompare(a.lastAired))
    .map((song) => entry(song, airDate(song.lastAired)));
  const lists: BandList[] = [
    {
      key: "heard",
      title: t("myConcerts.heard"),
      note: t("myConcerts.heardNote"),
      entries: heard
        .slice(0, BAND_LISTED)
        .map((found) => entry(found.song, t("myConcerts.concertCount", { count: found.concerts }))),
    },
    {
      key: "debuts",
      title: t("myConcerts.debuts"),
      note: t("myConcerts.debutsNote"),
      entries: caughtDebuts.slice(0, BAND_LISTED),
    },
    {
      key: "tourDebuts",
      title: t("myConcerts.tourDebuts"),
      note: t("myConcerts.tourDebutsNote"),
      entries: caughtTourDebuts.slice(0, BAND_LISTED),
    },
    {
      key: "rarities",
      title: t("myConcerts.rarities"),
      note: t("myConcerts.raritiesNote"),
      entries: caughtRarities.slice(0, BAND_LISTED),
    },
  ];
  const noSetlists = concerts.every((concert) => concert.songs === 0);
  return {
    picker:
      bands.length > 1
        ? {
            param: BAND_PARAM,
            label: t("myConcerts.bandLabel"),
            picked: String(band.id),
            options: bands.map((marked) => ({
              value: String(marked.band.id),
              text: t("myConcerts.bandOption", { band: marked.band.name, count: marked.count }),
            })),
          }
        : null,
    id: band.id,
    name: band.name,
    href: artistPath(band.artistSlug),
    yours: {
      title: t("myConcerts.yours", { band: band.name }),
      headingId: YOURS_HEADING,
      rows: concerts.map((concert) => yourConcert(concert, t, tc)),
      shown: YOURS_SHOWN,
    },
    glanceTitle: t("myConcerts.glance"),
    figures: figuresOf(concerts, heard, noSetlists, t),
    noSetlists: noSetlists ? t("myConcerts.noSetlists", { band: band.name }) : null,
    lists: lists.filter((list) => list.entries.length > 0),
  };
}

/** Each song heard at the visitor's concerts, with how many of them it was played at; the
 * most first. A song counts once per concert, however often it was played there. */
function heardSongs(seen: SeenBand, marked: Set<number>): Heard[] {
  const songs = new Map(seen.songs.map((song) => [song.recording, song]));
  const counts = new Map<string, Set<number>>();
  for (const play of seen.plays) {
    if (!marked.has(play.concert) || !songs.has(play.recording)) continue;
    const at = counts.get(play.recording) ?? new Set<number>();
    at.add(play.concert);
    counts.set(play.recording, at);
  }
  return [...counts]
    .flatMap(([recording, at]) => {
      const song = songs.get(recording);
      return song ? [{ song, concerts: at.size }] : [];
    })
    .toSorted(
      (a, b) =>
        b.concerts - a.concerts ||
        b.song.plays - a.song.plays ||
        a.song.title.localeCompare(b.song.title, locale),
    );
}

/** A concert on the visitor's own list: its row, unmarked from there. */
function yourConcert(concert: BandConcert, t: LiveText, tc: FormerText): ListRow {
  const row = concertRow(concert, concert.artistSlug, t, tc);
  return { ...row, concert: row.concert && { ...row.concert, unmark: true } };
}

function figuresOf(
  concerts: BandConcert[],
  heard: Heard[],
  noSetlists: boolean,
  t: MyConcertsText,
): Figure[] {
  const countries = new Set(concerts.flatMap((concert) => concert.country ?? []));
  const cities = new Set(concerts.flatMap((concert) => concert.cityId ?? []));
  return [
    { label: t("myConcerts.concerts"), value: String(concerts.length) },
    ...(noSetlists ? [] : [{ label: t("myConcerts.songs"), value: String(heard.length) }]),
    { label: t("myConcerts.countries"), value: String(countries.size) },
    { label: t("myConcerts.cities"), value: String(cities.size) },
  ];
}
