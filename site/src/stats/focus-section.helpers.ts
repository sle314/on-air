import type { getTranslations } from "next-intl/server";
import { airDate } from "@/i18n/format";
import type { Translate } from "@/i18n/index";
import { locale } from "@/i18n/index";
import { nameKey } from "@/search/fold";
import { airingsOf } from "@/shared/count";
import { artistPath } from "@/shared/urls";
import { episodeEndSongs, type SongCountEntry, streaks } from "@/stats/airing-highlights";
import { type Focus, type Picked, songLabel } from "@/stats/focus";
import type { SongOption } from "@/stats/focus-picker.helpers";
import { endPanel, songPanel, turnPanel } from "@/stats/highlight-cards.helpers";
import type { Bar } from "@/stats/highlight-charts.helpers";
import type { Figure } from "@/stats/highlight-layout.helpers";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import { decades, evergreens, yearSpan } from "@/stats/highlights";
import { percentOf } from "@/stats/percent";
import type {
  ArtistStat,
  EpisodeLink,
  ScopeEpisode,
  SongCount,
  SongEnds,
  SongStat,
  YearCount,
} from "@/stats/queries";
import type { StatsQuery } from "@/stats/stats-query";

type FocusText = Awaited<ReturnType<typeof getTranslations<"highlights.focus">>>;
type FigureText = Awaited<ReturnType<typeof getTranslations<"highlights.figure">>>;
type UnitText = Translate<"plays" | "episodes">;

const byName = (a: string, b: string) => a.localeCompare(b, locale);

export function focusFieldView(
  query: StatsQuery,
  /** The page's address with no artist or song picked, which a pick is added to. */
  href: string,
  picked: Picked,
  songs: SongStat[],
  artists: ArtistStat[],
  t: FocusText,
) {
  const artist = picked.artist?.name ?? query.artist;
  const song = picked.song ? songLabel(picked.song) : query.song;
  const artistKey = artist ? nameKey(artist) : "";
  // Most played first, so an empty field's few suggestions are the likeliest picks.
  const byLabel = new Map(
    songs
      .toSorted((a, b) => b.plays - a.plays || byName(a.title, b.title))
      .map((each) => [songLabel(each), each]),
  );
  const credited = (each: SongStat) => each.artists.some((one) => one.nameKey === artistKey);
  const songOptions: SongOption[] = [...byLabel.entries()]
    .filter(([, each]) => !artistKey || credited(each))
    .map(([label, each]) => ({
      label,
      artist: artist && credited(each) ? artist : (each.artists[0]?.name ?? null),
    }));
  const songKeys = new Set(
    (song ? byLabel.get(song)?.artists : undefined)?.map((one) => one.nameKey),
  );
  const missing = [
    ...(picked.unknown.artist && query.artist ? [query.artist] : []),
    ...(picked.unknown.song && query.song ? [query.song] : []),
  ];
  const artistNames = [
    ...new Set(
      artists
        .toSorted((a, b) => b.plays - a.plays || byName(a.name, b.name))
        .map((each) => each.name),
    ),
  ];
  const { search } = query;
  return {
    artist,
    song,
    artists: artistNames,
    songs: songOptions,
    songArtists: artists.filter((each) => songKeys.has(each.nameKey)).map((each) => each.name),
    href,
    text: {
      artist: t("artist"),
      song: t("song"),
      // A search cuts both lists short; saying so tells a short list from missing names.
      artistPlaceholder: search
        ? t("artistsMatch", { count: artistNames.length, search })
        : t("artistPlaceholder"),
      songPlaceholder: search
        ? t("songsMatch", { count: songOptions.length, search })
        : t("songPlaceholder"),
      clearArtist: t("clearArtist"),
      clearSong: t("clearSong"),
      clearBoth: t("clear"),
    },
    missing: missing.map((name) => ({ name, note: t("notFound", { name }) })),
  };
}

export const focusRecordings = (focus: Focus) =>
  focus.kind === "artist"
    ? { counted: focus.songs.map((song) => song.recording), song: null }
    : { counted: [focus.song.recording], song: focus.song.recording };

/** One bar a year from the first to the last, empty years included, each opening its
 * episodes. */
function yearBars(found: YearCount[], t: FocusText, th: HighlightText): Bar[] {
  const counts = new Map(found.map(({ year, count }) => [year, count]));
  const years = found.map(({ year }) => year);
  const bars: Bar[] = [];
  for (let year = Math.min(...years); year <= Math.max(...years); year += 1) {
    const count = counts.get(year) ?? 0;
    bars.push({
      key: String(year),
      short: String(year),
      name: String(year),
      title: t("yearPlays", { year: String(year), count }),
      value: count,
      opens: { title: th("panel.year", { year: String(year) }), subject: { panel: "year", year } },
    });
  }
  return bars;
}

export function focusHighlightsView({
  focus,
  songs,
  years,
  alongside,
  around,
  inRange,
  links,
  ends,
  t,
  tf,
  tg,
  tu,
}: {
  focus: Focus;
  songs: SongStat[];
  years: YearCount[];
  alongside: SongCount[];
  around: { before: SongCount[]; after: SongCount[] } | null;
  inRange: ScopeEpisode[];
  links: EpisodeLink[];
  ends: SongEnds[];
  t: HighlightText;
  tf: FocusText;
  tg: FigureText;
  tu: UnitText;
}) {
  const byRecording = new Map(songs.map((song) => [song.recording, song]));
  const counted = (found: SongCount[]) =>
    found.flatMap(({ recording, count }) => {
      const song = byRecording.get(recording);
      return song ? [{ song, count }] : [];
    });
  const listed = (found: SongCount[] | undefined) => {
    const kept = counted(found ?? []);
    return kept.length > 0 ? kept : null;
  };
  const own = focus.kind === "artist" ? focus.songs : [focus.song];
  const first = own.map((song) => song.firstAired).toSorted()[0] ?? "";
  const last =
    own
      .map((song) => song.lastAired)
      .toSorted()
      .at(-1) ?? "";
  const byDecade = focus.kind === "artist" ? decades(focus.songs) : [];
  const lasting = focus.kind === "artist" ? evergreens(focus.songs) : [];
  // Listed for an artist only: one song's run or ends rank it against nothing.
  const ranked = <T>(find: (songs: SongStat[]) => T[]) => {
    const found = focus.kind === "artist" ? find(focus.songs) : [];
    return found.length > 0 ? found : null;
  };
  const released = yearSpan(own);
  const plays = airingsOf(own);
  const playCount = (count: number) => tu("plays", { count });
  const focusName = focus.kind === "artist" ? focus.artist.name : focus.song.title;
  const figures: Figure[] = [
    { label: tg("plays"), value: tg("number", { value: plays }) },
    {
      label: tg("rank"),
      value: tg("rankValue", { rank: focus.standing.rank }),
      note:
        focus.kind === "artist"
          ? tg("ofArtists", { count: focus.standing.of })
          : tg("ofSongs", { count: focus.standing.of }),
    },
    { label: tg("share"), value: tg("sharePercent", percentOf(focus.standing.share, 0.001)) },
    focus.kind === "artist"
      ? { label: tg("songs"), value: tg("number", { value: focus.artist.songs }) }
      : { label: tg("episodes"), value: tg("number", { value: focus.song.episodes }) },
    ...(released
      ? [
          {
            label: tg("released"),
            value:
              released.first === released.last
                ? String(released.first)
                : tg("yearSpan", {
                    first: String(released.first),
                    last: String(released.last),
                  }),
          },
        ]
      : []),
    { label: tg("firstAired"), value: airDate(first) },
    { label: tg("lastAired"), value: airDate(last) },
  ];
  return {
    artistLink:
      focus.kind === "artist"
        ? { href: artistPath(focus.artist.slug), name: focus.artist.name }
        : null,
    song: focus.kind === "song" ? focus.song : null,
    yearBars: years.length > 0 ? yearBars(years, tf, t) : null,
    decades: byDecade.length > 0 ? byDecade : null,
    figures,
    artistSongs: focus.kind === "artist" ? focus.songs.map((song) => ({ song })) : null,
    lasting: lasting.length > 0 ? lasting : null,
    streaks: ranked((theirs) => streaks(links, inRange, theirs)),
    openers: ranked((theirs) => episodeEndSongs(ends, theirs, "opened")),
    closers: ranked((theirs) => episodeEndSongs(ends, theirs, "closed")),
    episodeCount: ({ count }: SongCountEntry) => tu("episodes", { count }),
    openerOpens: endPanel("opened", t),
    closerOpens: endPanel("closed", t),
    before: listed(around?.before),
    after: listed(around?.after),
    alongside: listed(alongside),
    playCount,
    songPlays: ({ song }: { song: SongStat }) => playCount(song.plays),
    songOpens: (song: SongStat) => songPanel(song, t),
    times: ({ count }: { count: number }) => tf("times", { count }),
    inEpisodes: ({ count }: { count: number }) => t("inEpisodes", { count }),
    // Only a song has neighbours; each count opens the episodes the two aired in turn in.
    beforeOpens:
      focus.kind === "song" ? (song: SongStat) => turnPanel(song, focus.song, t) : undefined,
    afterOpens:
      focus.kind === "song" ? (song: SongStat) => turnPanel(focus.song, song, t) : undefined,
    alongsideOpens: (song: SongStat): Opened => ({
      title: t("panel.episodesAlongside", { name: focusName }),
      subject: { panel: "alongside", rec: song.recording },
    }),
  };
}
