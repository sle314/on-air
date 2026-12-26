import { type FormerText, localCountryName } from "@/countries/names";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import {
  albumsCovered,
  BAND_LISTED,
  cityOf,
  closers,
  concertsPerYear,
  countryOf,
  covers,
  debuts,
  debutsPerYear,
  encores,
  gaps,
  longestSetlists,
  mainSetClosers,
  openers,
  type PlaceCount,
  places,
  rarities,
  type Slot,
  type SongCount,
  setlistsOf,
  typicalSet,
  venueOf,
  type YearCount,
} from "@/live/band-highlights";
import { isOwnSong } from "@/live/live-songs-page.helpers";
import type { BandAlbum, ConcertSummary, LiveSeries, SetlistPlay } from "@/live/queries";
import { bandSongPath, concertPath } from "@/shared/urls";
import type { Bar } from "@/stats/highlight-charts.helpers";
import type { Figure } from "@/stats/highlight-layout.helpers";
import type { Opened } from "@/stats/highlight-lists.helpers";
import type { Share } from "@/stats/highlights";
import { percentOf } from "@/stats/percent";
import type { SongStat } from "@/stats/queries";

type ListKey =
  | "typical"
  | "openers"
  | "closers"
  | "mainClosers"
  | "encores"
  | "debuts"
  | "gaps"
  | "rarities"
  | "covers"
  | "albums"
  | "longest"
  | "cities"
  | "venues";

type Key =
  | ListKey
  | `${ListKey}Note`
  | "glance"
  | "concerts"
  | "known"
  | "songs"
  | "countries"
  | "glanceCovers"
  | "glanceCities"
  | "perConcert"
  | "perConcertValue"
  | "perYear"
  | "perYearNote"
  | "yearColumn"
  | "concertsColumn"
  | "songsColumn"
  | "yearConcerts"
  | "yearDebuts"
  | "debutsPerYear"
  | "debutsPerYearNote"
  | "countriesTitle"
  | "countriesNote"
  | "gapValue"
  | "albumPlayed"
  | "ep"
  | "concertCount"
  | "playCount"
  | "songCount"
  | "share"
  | "empty"
  | `open.${Slot | "year" | "debut" | "place" | "venue"}`;

export type BandHighlightText = Translate<`bandHighlights.${Key}`>;

/** One entry of a ranked list: what it names, where it links, and its count. */
export interface BandEntry {
  key: string;
  href: string | null;
  name: string;
  detail?: string;
  value: string;
  /** What its value opens, when it counts concerts. */
  opens?: Opened;
}

/** A ranked entry for a song of the band, linking its page of the band's plays. */
export const bandSongEntry = (
  band: LiveSeries,
  song: SongStat,
  value: string,
  detail = isOwnSong(song, band) ? undefined : song.artist,
): BandEntry => ({
  key: song.recording,
  href: bandSongPath(band.artistSlug, song.slug),
  name: song.title,
  detail,
  value,
});

/** A ranked entry for a concert of the band, by its date and place, linking its setlist. */
export const bandConcertEntry = (
  band: LiveSeries,
  concert: ConcertSummary,
  value: string,
): BandEntry => ({
  key: String(concert.id),
  href: concertPath(band.artistSlug, concert.id, concert.date, concert.city),
  name: airDate(concert.date),
  detail: placeOfConcert(concert),
  value,
});

/** An entry for one of the band's albums, by its title, year and whether it is an EP, with how
 * much of it counts. */
export const albumEntry = (album: BandAlbum, value: string, epLabel: string): BandEntry => ({
  key: String(album.id),
  href: null,
  name: album.title,
  detail:
    [album.released?.slice(0, 4), album.kind === "ep" ? epLabel : undefined]
      .filter(Boolean)
      .join(" · ") || undefined,
  value,
});

export interface BandList {
  key: string;
  title: string;
  note: string;
  entries: BandEntry[];
}

/** A band's highlights over its concerts, or one tour's: figures, yearly bars, the countries
 * it played and ranked lists, each list only when it has something to say. */
export function bandHighlightsView({
  band,
  plays,
  songs,
  concerts,
  albums,
  t,
  tc,
}: {
  band: LiveSeries;
  plays: SetlistPlay[];
  songs: SongStat[];
  concerts: ConcertSummary[];
  albums: BandAlbum[];
  t: BandHighlightText;
  tc: FormerText;
}) {
  const setlists = setlistsOf(plays);
  const known = setlists.length;
  const own = (song: SongStat) => isOwnSong(song, band);
  const byId = new Map(concerts.map((concert) => [concert.id, concert]));
  const songEntry = (song: SongStat, value: string, detail?: string) =>
    bandSongEntry(band, song, value, detail);
  const opensSlot = (song: SongStat, slot: Slot): Opened => ({
    title: t(`bandHighlights.open.${slot}`, { song: song.title }),
    subject: { panel: "slot", rec: song.recording, slot },
  });
  const slotEntry = (song: SongStat, value: string, slot: Slot) => ({
    ...songEntry(song, value),
    opens: opensSlot(song, slot),
  });
  const whole = (key: ListKey, entries: BandEntry[]): BandList => ({
    key,
    title: t(`bandHighlights.${key}`),
    note: t(`bandHighlights.${key}Note`),
    entries,
  });
  const countedEntries = (found: SongCount[], of: number, slot: Slot) =>
    found.map(({ song, count }) =>
      slotEntry(
        song,
        t("bandHighlights.share", { count, ...percentOf(of > 0 ? count / of : 0) }),
        slot,
      ),
    );
  const placeName = (place: PlaceCount, withCountry: boolean) =>
    withCountry && place.country
      ? `${place.name}, ${localCountryName(place.country, tc)}`
      : place.name;
  const placeEntries = (found: PlaceCount[], of: "city" | "venue") =>
    found.map((place) => {
      const name = placeName(place, of === "city");
      return {
        key: place.key,
        href: null,
        name,
        value: t("bandHighlights.concertCount", { count: place.concerts }),
        opens: {
          title: t(of === "venue" ? "bandHighlights.open.venue" : "bandHighlights.open.place", {
            place: name,
          }),
          subject: { panel: "place", of, key: place.key },
        },
      };
    });
  const withEncore = setlists.filter((setlist) => setlist.some((play) => play.encore)).length;
  const debutList = debuts(setlists, songs);
  const countries = places(concerts, countryOf);
  const placed = countries.reduce((sum, place) => sum + place.concerts, 0);
  const lists: BandList[] = [
    whole("typical", countedEntries(typicalSet(setlists, songs), known, "played")),
    whole("openers", countedEntries(openers(setlists, songs), known, "opened")),
    whole("closers", countedEntries(closers(setlists, songs), known, "closed")),
    whole("mainClosers", countedEntries(mainSetClosers(setlists, songs), withEncore, "mainClosed")),
    whole(
      "encores",
      encores(setlists, songs).map(({ song, count }) =>
        slotEntry(song, t("bandHighlights.playCount", { count }), "encore"),
      ),
    ),
    whole(
      "debuts",
      debutList
        .slice(0, BAND_LISTED)
        .map((debut) =>
          songEntry(debut.song, airDate(debut.date), placeOfConcert(byId.get(debut.concert))),
        ),
    ),
    whole(
      "gaps",
      gaps(setlists, songs).map((gap) =>
        songEntry(
          gap.song,
          t("bandHighlights.gapValue", { count: gap.missed }),
          `${airDate(gap.from)} – ${airDate(gap.to)}`,
        ),
      ),
    ),
    whole(
      "rarities",
      rarities(songs).map((song) => slotEntry(song, airDate(song.lastAired), "played")),
    ),
    whole(
      "covers",
      covers(songs, own).map((song) =>
        slotEntry(song, t("bandHighlights.playCount", { count: song.plays }), "played"),
      ),
    ),
    whole(
      "albums",
      albumsCovered(albums, new Set(plays.map((play) => play.recording))).map(
        ({ album, covered }) =>
          albumEntry(
            album,
            t("bandHighlights.albumPlayed", {
              played: covered,
              total: album.songs.length,
              ...percentOf(covered / album.songs.length),
            }),
            t("bandHighlights.ep"),
          ),
      ),
    ),
    whole(
      "longest",
      longestSetlists(concerts).map((concert) =>
        bandConcertEntry(band, concert, t("bandHighlights.songCount", { count: concert.songs })),
      ),
    ),
    whole("cities", placeEntries(places(concerts, cityOf), "city")),
    whole(
      "venues",
      placeEntries(
        places(concerts, venueOf).filter((venue) => venue.concerts > 1),
        "venue",
      ),
    ),
  ];
  return {
    empty: concerts.length === 0,
    emptyText: t("bandHighlights.empty"),
    glanceTitle: t("bandHighlights.glance"),
    figures: glanceFigures({ concerts, known, songs, own, countries, plays, t }),
    years: {
      title: t("bandHighlights.perYear"),
      note: t("bandHighlights.perYearNote"),
      column: t("bandHighlights.yearColumn"),
      valueColumn: t("bandHighlights.concertsColumn"),
      bars: yearBars(
        concertsPerYear(concerts),
        (count) => t("bandHighlights.yearConcerts", { count }),
        (year) => ({
          title: t("bandHighlights.open.year", { year }),
          subject: { panel: "year", year },
        }),
      ),
    },
    debutYears: {
      title: t("bandHighlights.debutsPerYear"),
      note: t("bandHighlights.debutsPerYearNote"),
      column: t("bandHighlights.yearColumn"),
      valueColumn: t("bandHighlights.songsColumn"),
      bars: yearBars(
        debutsPerYear(debutList),
        (count) => t("bandHighlights.yearDebuts", { count }),
        (year) => ({
          title: t("bandHighlights.open.debut", { year }),
          subject: { panel: "debut", year },
        }),
      ),
    },
    countries: {
      title: t("bandHighlights.countriesTitle"),
      note: t("bandHighlights.countriesNote"),
      shares: countries.map(
        (place): Share => ({
          key: place.key,
          name: localCountryName(place.key, tc),
          plays: place.concerts,
          share: placed > 0 ? place.concerts / placed : 0,
        }),
      ),
      opens: (share: Share): Opened => ({
        title: t("bandHighlights.open.place", { place: share.name }),
        subject: { panel: "place", of: "country", key: share.key },
      }),
    },
    lists: lists.filter((list) => list.entries.length > 0),
  };
}

function glanceFigures({
  concerts,
  known,
  songs,
  own,
  countries,
  plays,
  t,
}: {
  concerts: ConcertSummary[];
  known: number;
  songs: SongStat[];
  own: (song: SongStat) => boolean;
  countries: PlaceCount[];
  plays: SetlistPlay[];
  t: BandHighlightText;
}): Figure[] {
  const cities = new Set(
    concerts.flatMap((concert) => {
      const city = cityOf(concert);
      return city ? [city.key] : [];
    }),
  );
  return [
    { label: t("bandHighlights.concerts"), value: String(concerts.length) },
    { label: t("bandHighlights.known"), value: String(known) },
    { label: t("bandHighlights.songs"), value: String(songs.length) },
    {
      label: t("bandHighlights.glanceCovers"),
      value: String(songs.filter((song) => !own(song)).length),
    },
    { label: t("bandHighlights.countries"), value: String(countries.length) },
    { label: t("bandHighlights.glanceCities"), value: String(cities.size) },
    ...(known > 0
      ? [
          {
            label: t("bandHighlights.perConcert"),
            value: t("bandHighlights.perConcertValue", { count: plays.length / known }),
          },
        ]
      : []),
  ];
}

export const placeOfConcert = (concert: ConcertSummary | undefined) =>
  concert?.venue ?? concert?.city ?? undefined;

export function yearBars(
  found: YearCount[],
  title: (count: number) => string,
  opens?: (year: number) => Opened,
): Bar[] {
  return found.map(({ year, count }) => ({
    key: String(year),
    short: `'${String(year % 100).padStart(2, "0")}`,
    name: String(year),
    title: `${year}: ${title(count)}`,
    value: count,
    // A year with nothing counted has nothing to open.
    opens: count > 0 ? opens?.(year) : undefined,
  }));
}
