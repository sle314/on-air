import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { airDate } from "@/i18n/format";
import { artistPath } from "@/shared/urls";
import { type AiredIn, sharedEpisodes } from "@/stats/aired-in";
import { type Focus, type Picked, songLabel } from "@/stats/focus";
import { FocusPicker } from "@/stats/focus-picker";
import {
  type Bar,
  Bars,
  Card,
  decadeBars,
  Entry,
  EpisodeDates,
  Glance,
  type Opened,
  percentOf,
  Ranked,
  SongName,
  SongPlays,
} from "@/stats/highlight-parts";
import { decadeSongs, decades, evergreens, LISTED, yearSpan } from "@/stats/highlights";
import {
  airedAlongside,
  airingsByYear,
  neighbours,
  type ShowArtist,
  type ShowSong,
  type SongCount,
  type StatsScope,
  type YearCount,
} from "@/stats/queries";
import { type StatsQuery, statsHref } from "@/stats/stats-query";

/** The artist and song fields, and a word when a picked one didn't air. */
export async function FocusField({
  query,
  picked,
  songs,
  artists,
}: {
  query: StatsQuery;
  picked: Picked;
  songs: ShowSong[];
  artists: ShowArtist[];
}) {
  const t = await getTranslations("highlights.focus");
  const byName = (a: string, b: string) => a.localeCompare(b);
  const songOptions = [...new Map(songs.map((song) => [songLabel(song), song])).values()]
    .map((song) => ({
      label: songLabel(song),
      artists: song.artists.map((credited) => credited.name),
    }))
    .toSorted((a, b) => byName(a.label, b.label));
  const missing = [
    ...(picked.unknown.artist && query.artist ? [query.artist] : []),
    ...(picked.unknown.song && query.song ? [query.song] : []),
  ];
  return (
    <div className="space-y-2">
      <FocusPicker
        artist={picked.artist?.name ?? query.artist}
        song={picked.song ? songLabel(picked.song) : query.song}
        artists={[...new Set(artists.map((artist) => artist.name))].toSorted(byName)}
        songs={songOptions}
        href={statsHref({ ...query, artist: null, song: null }, "highlights")}
        text={{
          artist: t("artist"),
          song: t("song"),
          artistPlaceholder: t("artistPlaceholder"),
          songPlaceholder: t("songPlaceholder"),
          clearArtist: t("clearArtist"),
          clearSong: t("clearSong"),
          clearBoth: t("clear"),
        }}
      />
      {missing.map((name) => (
        <p key={name} className="text-sm text-muted-foreground">
          {t("notFound", { name })}
        </p>
      ))}
    </div>
  );
}

/** What stands out about one artist or song in the counted episodes. */
export async function FocusHighlights({
  focus,
  scope,
  songs,
  aired,
}: {
  focus: Focus;
  scope: StatsScope;
  songs: ShowSong[];
  aired: AiredIn;
}) {
  const [t, tf, tg, tu] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("highlights.focus"),
    getTranslations("highlights.figure"),
    getTranslations("units"),
  ]);
  const recordings =
    focus.kind === "artist" ? focus.songs.map((song) => song.recording) : [focus.song.recording];
  const [years, alongside, around] = await Promise.all([
    airingsByYear(scope, recordings),
    airedAlongside(scope, recordings, LISTED),
    focus.kind === "song" ? neighbours(scope, focus.song.recording, LISTED) : null,
  ]);
  const byRecording = new Map(songs.map((song) => [song.recording, song]));
  const counted = (found: SongCount[]) =>
    found.flatMap(({ recording, count }) => {
      const song = byRecording.get(recording);
      return song ? [{ song, count }] : [];
    });
  const own = focus.kind === "artist" ? focus.songs : [focus.song];
  const first = own.map((song) => song.firstAired).toSorted()[0] ?? "";
  const last =
    own
      .map((song) => song.lastAired)
      .toSorted()
      .at(-1) ?? "";
  const byDecade = focus.kind === "artist" ? decades(focus.songs) : [];
  const lasting = focus.kind === "artist" ? evergreens(focus.songs) : [];
  const released = yearSpan(own);
  const plays = own.reduce((sum, song) => sum + song.plays, 0);
  const episodesOf = (song: ShowSong): Opened => ({
    title: t("panel.episodesWith", { name: song.title }),
    content: <EpisodeDates episodes={aired.get(song.recording) ?? []} t={t} />,
  });
  const focusName = focus.kind === "artist" ? focus.artist.name : focus.song.title;
  const songList = (
    found: { song: ShowSong; count: number }[],
    value: (count: number) => string,
    opens?: (song: ShowSong) => Opened,
  ) => (
    <Ranked>
      {found.map(({ song, count }) => (
        <Entry
          key={song.recording}
          name={<SongName song={song} />}
          value={value(count)}
          opens={opens?.(song)}
        />
      ))}
    </Ranked>
  );
  return (
    <section aria-label={t("label")} className="space-y-4">
      <h2 className="font-heading text-lg font-semibold tracking-tight">
        {focus.kind === "artist" ? (
          <Link href={artistPath(focus.artist.slug)} className="hover:underline">
            {focus.artist.name}
          </Link>
        ) : (
          <SongName song={focus.song} />
        )}
      </h2>
      <Glance
        title={t("glance")}
        beside={[
          ...(years.length > 0
            ? [
                <Card key="years" title={tf("byYear")} note={tf("byYearNote")}>
                  <Bars bars={yearBars(years, tf)} column={tf("year")} t={t} />
                </Card>,
              ]
            : []),
          ...(byDecade.length > 0
            ? [
                <Card key="decades" title={t("decades")} note={t("decadesNote")}>
                  <Bars
                    bars={decadeBars(byDecade, t, (decade) => ({
                      title: t("panel.decadeSongs", { start: String(decade.start) }),
                      content: (
                        <SongPlays
                          songs={decadeSongs(own, decade.start, own.length)}
                          plays={(count) => tu("plays", { count })}
                        />
                      ),
                    }))}
                    column={t("decadeColumn")}
                    t={t}
                  />
                </Card>,
              ]
            : []),
        ]}
        figures={[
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
        ]}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {focus.kind === "artist" && (
          <Card title={tf("songs")}>
            {songList(
              focus.songs.map((song) => ({ song, count: song.plays })),
              (count) => tu("plays", { count }),
              episodesOf,
            )}
          </Card>
        )}
        {lasting.length > 0 && (
          <Card title={t("evergreens")} note={t("evergreensNote")}>
            {songList(
              lasting.map((song) => ({ song, count: song.plays })),
              (count) => tu("plays", { count }),
              episodesOf,
            )}
          </Card>
        )}
        {around && around.before.length > 0 && (
          <Card title={tf("before")}>
            {songList(counted(around.before), (count) => tf("times", { count }))}
          </Card>
        )}
        {around && around.after.length > 0 && (
          <Card title={tf("after")}>
            {songList(counted(around.after), (count) => tf("times", { count }))}
          </Card>
        )}
        {alongside.length > 0 && (
          <Card title={tf("alongside")} note={tf("alongsideNote")}>
            {songList(
              counted(alongside),
              (count) => t("inEpisodes", { count }),
              (song) => ({
                title: t("panel.episodesAlongside", { name: focusName }),
                content: (
                  <EpisodeDates
                    episodes={sharedEpisodes(aired, song.recording, recordings).map((episode) => ({
                      ...episode,
                      plays: 1,
                    }))}
                    t={t}
                  />
                ),
              }),
            )}
          </Card>
        )}
      </div>
    </section>
  );
}

type FocusText = Awaited<ReturnType<typeof getTranslations<"highlights.focus">>>;

/** One bar a year from the first to the last, empty years included. */
function yearBars(found: YearCount[], t: FocusText): Bar[] {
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
    });
  }
  return bars;
}
