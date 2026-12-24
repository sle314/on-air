import type { FormerText } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { locale } from "@/i18n/index";
import type { ListRow } from "@/list/rows";
import { BAND_LISTED, debuts, setlistsOf } from "@/live/band-highlights";
import type { BandEntry, BandList } from "@/live/band-highlights.helpers";
import { bandConcertRow } from "@/live/live-index-page.helpers";
import type { LiveText } from "@/live/live-page.helpers";
import type { BandConcert } from "@/live/queries";
import type { MyConcerts, SeenBand } from "@/marks/my-concerts";
import { bandSongPath } from "@/shared/urls";
import type { Figure } from "@/stats/highlight-layout.helpers";
import type { SongStat } from "@/stats/queries";

type Key =
  | "glance"
  | "concerts"
  | "bands"
  | "songs"
  | "countries"
  | "cities"
  | "heard"
  | "heardNote"
  | "debuts"
  | "debutsNote"
  | "rarities"
  | "raritiesNote"
  | "yours"
  | "add"
  | "concertCount"
  | "empty"
  | "delete"
  | "deleteWarning"
  | "deleteConfirm"
  | "deleteCancel"
  | "deleteFailed";

export type MyConcertsText = Translate<`myConcerts.${Key}`> & LiveText;

/** Where a visitor finds more concerts to mark: every concert of every band. */
export const ADD_CONCERTS = "/live";

export const PAGE_HEADING = "my-concerts";
const YOURS_HEADING = "your-concerts";
/** Where focus goes when the row that had it is unmarked away: the list, or the page once the
 * list is gone. */
export const FOCUS_AFTER_UNMARK = [YOURS_HEADING, PAGE_HEADING] as const;
// More than a screenful of concerts waits for "Show all".
const YOURS_SHOWN = 20;

export interface DeleteAccountLabels {
  delete: string;
  warning: string;
  confirm: string;
  cancel: string;
  failed: string;
}

export function deleteAccountLabels(t: MyConcertsText): DeleteAccountLabels {
  return {
    delete: t("myConcerts.delete"),
    warning: t("myConcerts.deleteWarning"),
    confirm: t("myConcerts.deleteConfirm"),
    cancel: t("myConcerts.deleteCancel"),
    failed: t("myConcerts.deleteFailed"),
  };
}

/** One band's song: two bands may play the same recording. */
const heardKey = (band: SeenBand, song: SongStat) => `${band.band.id}|${song.recording}`;

/** Entries from every band, newest first; stable, so one concert's keep their order. */
const newestFirst = (dated: { date: string; entry: BandEntry }[]): BandEntry[] =>
  dated.toSorted((a, b) => b.date.localeCompare(a.date)).map((found) => found.entry);

interface Heard {
  song: SongStat;
  band: SeenBand;
  concerts: number;
}

/** The visitor's concerts and what they heard there: figures, then ranked lists, each only
 * when it has something to say. */
export function myConcertsView({
  mine,
  t,
  tc,
}: {
  mine: MyConcerts;
  t: MyConcertsText;
  tc: FormerText;
}) {
  const { concerts, bands } = mine;
  const marked = new Set(concerts.map((concert) => concert.id));
  const heard = heardSongs(bands, marked);
  const entry = (found: { song: SongStat; band: SeenBand }, value: string): BandEntry => ({
    key: heardKey(found.band, found.song),
    href: bandSongPath(found.band.band.artistSlug, found.song.slug),
    name: found.song.title,
    detail: found.band.band.name,
    value,
  });
  const caughtDebuts = newestFirst(
    bands.flatMap((band) =>
      debuts(setlistsOf(band.plays), band.songs)
        .filter((debut) => marked.has(debut.concert))
        .map((debut) => ({
          date: debut.date,
          entry: entry({ song: debut.song, band }, airDate(debut.date)),
        })),
    ),
  );
  const heardKeys = new Set(heard.map((found) => heardKey(found.band, found.song)));
  // Played at one concert in all, and that one is the visitor's.
  const caughtRarities = newestFirst(
    bands.flatMap((band) =>
      band.songs
        .filter((song) => song.episodes === 1 && heardKeys.has(heardKey(band, song)))
        .map((song) => ({
          date: song.lastAired,
          entry: entry({ song, band }, airDate(song.lastAired)),
        })),
    ),
  );
  const lists: BandList[] = [
    {
      key: "heard",
      title: t("myConcerts.heard"),
      note: t("myConcerts.heardNote"),
      entries: heard
        .slice(0, BAND_LISTED)
        .map((found) => entry(found, t("myConcerts.concertCount", { count: found.concerts }))),
    },
    {
      key: "debuts",
      title: t("myConcerts.debuts"),
      note: t("myConcerts.debutsNote"),
      entries: caughtDebuts.slice(0, BAND_LISTED),
    },
    {
      key: "rarities",
      title: t("myConcerts.rarities"),
      note: t("myConcerts.raritiesNote"),
      entries: caughtRarities.slice(0, BAND_LISTED),
    },
  ];
  return {
    deleteLabels: deleteAccountLabels(t),
    add: { href: ADD_CONCERTS, text: t("myConcerts.add") },
    yours: {
      title: t("myConcerts.yours"),
      headingId: YOURS_HEADING,
      rows: concerts.map((concert) => yourConcert(concert, t, tc)),
      shown: YOURS_SHOWN,
    },
    empty: concerts.length === 0,
    emptyText: t("myConcerts.empty"),
    glanceTitle: t("myConcerts.glance"),
    figures: figuresOf(concerts, bands, heard, t),
    lists: lists.filter((list) => list.entries.length > 0),
  };
}

/** Each song heard at the visitor's concerts, with how many of them it was played at; the
 * most first. A song counts once per concert, however often it was played there. */
function heardSongs(bands: SeenBand[], marked: Set<number>): Heard[] {
  return bands
    .flatMap((band) => {
      const songs = new Map(band.songs.map((song) => [song.recording, song]));
      const counts = new Map<string, Set<number>>();
      for (const play of band.plays) {
        if (!marked.has(play.concert) || !songs.has(play.recording)) continue;
        const at = counts.get(play.recording) ?? new Set<number>();
        at.add(play.concert);
        counts.set(play.recording, at);
      }
      return [...counts].flatMap(([recording, at]) => {
        const song = songs.get(recording);
        return song ? [{ song, band, concerts: at.size }] : [];
      });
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
  const row = bandConcertRow(concert, t, tc);
  return { ...row, concert: row.concert && { ...row.concert, unmark: true } };
}

function figuresOf(
  concerts: BandConcert[],
  bands: SeenBand[],
  heard: Heard[],
  t: MyConcertsText,
): Figure[] {
  const countries = new Set(concerts.flatMap((concert) => concert.country ?? []));
  const cities = new Set(concerts.flatMap((concert) => concert.cityId ?? []));
  return [
    { label: t("myConcerts.concerts"), value: String(concerts.length) },
    { label: t("myConcerts.bands"), value: String(bands.length) },
    { label: t("myConcerts.songs"), value: String(heard.length) },
    { label: t("myConcerts.countries"), value: String(countries.size) },
    { label: t("myConcerts.cities"), value: String(cities.size) },
  ];
}
