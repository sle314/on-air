import Form from "next/form";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { airDate } from "@/i18n/format";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { artistPath } from "@/shared/urls";
import { type Focus, songLabel } from "@/stats/focus";
import { type Bar, Bars, Card, decadeBars, Entry, Ranked, SongName } from "@/stats/highlight-parts";
import { decades, evergreens, LISTED, releaseYear } from "@/stats/highlights";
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

/** Picks the artist or song whose highlights to show, keeping the page's filters. */
export async function FocusPicker({
  query,
  songs,
  artists,
  notFound,
}: {
  query: StatsQuery;
  songs: ShowSong[];
  artists: ShowArtist[];
  notFound: boolean;
}) {
  const t = await getTranslations("highlights.focus");
  const kept = { ...query, focus: null };
  return (
    <div className="space-y-2">
      <Form action="/stats/highlights" className="flex flex-wrap items-end gap-2">
        {query.show && <input type="hidden" name="show" value={query.show} />}
        {query.from && <input type="hidden" name="from" value={query.from} />}
        {query.to && <input type="hidden" name="to" value={query.to} />}
        {query.episodes?.map((id) => (
          <input key={id} type="hidden" name="e" value={id} />
        ))}
        {query.countries.map((code) => (
          <input key={code} type="hidden" name="country" value={code} />
        ))}
        {query.except && <input type="hidden" name="except" value="1" />}
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor="stats-focus" className="text-muted-foreground">
            {t("label")}
          </label>
          <Input
            id="stats-focus"
            name="focus"
            list="stats-focus-options"
            defaultValue={query.focus ?? ""}
            placeholder={t("placeholder")}
            className="w-80 max-w-full"
          />
          <datalist id="stats-focus-options">
            {artists.map((artist) => (
              <option key={`artist-${artist.id}`} value={artist.name} />
            ))}
            {songs.map((song) => (
              <option key={song.recording} value={songLabel(song)} />
            ))}
          </datalist>
        </div>
        <Button type="submit">{t("apply")}</Button>
        {query.focus && (
          <Link
            href={statsHref(kept, "highlights")}
            className="pb-1.5 text-sm text-muted-foreground underline hover:text-foreground"
          >
            {t("clear")}
          </Link>
        )}
      </Form>
      {notFound && query.focus && (
        <p className="text-sm text-muted-foreground">{t("notFound", { name: query.focus })}</p>
      )}
    </div>
  );
}

/** What stands out about one artist or song in the counted episodes. */
export async function FocusHighlights({
  focus,
  scope,
  songs,
}: {
  focus: Focus;
  scope: StatsScope;
  songs: ShowSong[];
}) {
  const [t, tf, tu] = await Promise.all([
    getTranslations("highlights"),
    getTranslations("highlights.focus"),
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
  const year = focus.kind === "song" ? releaseYear(focus.song) : null;
  const songList = (
    found: { song: ShowSong; count: number }[],
    value: (count: number) => string,
  ) => (
    <Ranked more={t("showMore")}>
      {found.map(({ song, count }) => (
        <Entry key={song.recording} name={<SongName song={song} />} value={value(count)} />
      ))}
    </Ranked>
  );
  return (
    <section aria-label={t("label")} className="space-y-3">
      <h2 className="font-heading text-lg font-semibold tracking-tight">
        {focus.kind === "artist" ? (
          <Link href={artistPath(focus.artist.slug)} className="hover:underline">
            {focus.artist.name}
          </Link>
        ) : (
          <SongName song={focus.song} />
        )}
      </h2>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title={t("glance")}>
          <p>
            {focus.kind === "artist"
              ? tf("artistGlance", {
                  plays: focus.artist.plays,
                  rank: focus.standing.rank,
                  of: focus.standing.of,
                  share: focus.standing.share,
                })
              : tf("songGlance", {
                  plays: focus.song.plays,
                  rank: focus.standing.rank,
                  of: focus.standing.of,
                  share: focus.standing.share,
                })}
          </p>
          <p className="text-muted-foreground">
            {[
              ...(focus.kind === "artist"
                ? [tu("songs", { count: focus.artist.songs })]
                : [tu("episodes", { count: focus.song.episodes })]),
              tf("aired", { first: airDate(first), last: airDate(last) }),
              ...(year ? [tf("released", { year: String(year) })] : []),
            ].join(" · ")}
          </p>
        </Card>
        {focus.kind === "artist" && (
          <Card title={tf("songs")}>
            {songList(
              focus.songs.map((song) => ({ song, count: song.plays })),
              (count) => tu("plays", { count }),
            )}
          </Card>
        )}
        {years.length > 0 && (
          <Card title={tf("byYear")} note={tf("byYearNote")}>
            <Bars bars={yearBars(years, tf)} column={tf("year")} t={t} />
          </Card>
        )}
        {byDecade.length > 0 && (
          <Card title={t("decades")} note={t("decadesNote")}>
            <Bars bars={decadeBars(byDecade, t)} column={t("decadeColumn")} t={t} />
          </Card>
        )}
        {lasting.length > 0 && (
          <Card title={t("evergreens")} note={t("evergreensNote")}>
            {songList(
              lasting.map((song) => ({ song, count: song.plays })),
              (count) => tu("plays", { count }),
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
            {songList(counted(alongside), (count) => t("inEpisodes", { count }))}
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
