import Link from "next/link";
import type { getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { airDate } from "@/i18n/format";
import { Details } from "@/shared/details";
import { artistPath, episodePath, songPath } from "@/shared/urls";
import type { AiredEpisode } from "@/stats/aired-in";
import type { SongStat } from "@/stats/queries";

export type HighlightText = Awaited<ReturnType<typeof getTranslations<"highlights">>>;

/** About how many entries the list box shows before it scrolls. */
const IN_VIEW = 10;

/** A ranked list sized for about ten entries, scrolling through the rest; its foot fades,
 * since some systems hide scrollbars until one scrolls. */
export function Ranked({ children }: { children: ReactNode[] }) {
  return children.length > IN_VIEW ? (
    <div className="relative">
      <ol className="scroll-shown max-h-64 divide-y divide-border/60 pr-2 pb-6">{children}</ol>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-background to-transparent"
      />
    </div>
  ) : (
    <ol className="divide-y divide-border/60">{children}</ol>
  );
}

/** What a count in a list opens: a title for its panel and what goes in it. */
export interface Opened {
  title: string;
  content: ReactNode;
}

export function Entry({ name, value, opens }: { name: ReactNode; value: string; opens?: Opened }) {
  return (
    <li className="flex items-center justify-between gap-3 py-1">
      <span className="min-w-0 [&_a]:hover:underline">{name}</span>
      <span className="shrink-0 text-right text-muted-foreground tabular-nums">
        {opens ? (
          <Details trigger={value} title={opens.title}>
            {opens.content}
          </Details>
        ) : (
          value
        )}
      </span>
    </li>
  );
}

/** A ranked list of songs, each named with its artists, beside the value `value` gives. */
export function SongEntries<T extends { song: SongStat }>({
  found,
  value,
  opens,
}: {
  found: T[];
  value: (entry: T) => string;
  opens?: (song: SongStat) => Opened;
}) {
  return (
    <Ranked>
      {found.map((entry) => (
        <Entry
          key={entry.song.recording}
          name={<SongName song={entry.song} />}
          value={value(entry)}
          opens={opens?.(entry.song)}
        />
      ))}
    </Ranked>
  );
}

export function SongName({ song }: { song: SongStat }) {
  return (
    <span className="block">
      <Link href={songPath(song.slug)}>{song.title}</Link>
      <span className="text-muted-foreground">
        {" · "}
        {song.artists.length === 0
          ? song.artist
          : song.artists.map((artist, index) => (
              <Fragment key={artist.id}>
                {index > 0 && ", "}
                <Link href={artistPath(artist.slug)}>{artist.name}</Link>
              </Fragment>
            ))}
      </span>
    </span>
  );
}

/** Songs with how often each aired, for a panel; `byline` adds each song's artist. */
export function SongPlays({
  songs,
  plays,
  byline = false,
}: {
  songs: SongStat[];
  plays: (count: number) => string;
  byline?: boolean;
}) {
  return (
    <ol className="space-y-1">
      {songs.map((song) => (
        <li key={song.recording} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0">
            <Link href={songPath(song.slug)} className="hover:underline">
              {song.title}
            </Link>
            {byline && (
              <span className="text-muted-foreground">
                {" · "}
                {song.artist}
              </span>
            )}
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">{plays(song.plays)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Episodes by air date, newest first, each marked with how often the song aired in it when more
 * than once. Their titles stay on hover: in one show's stats they mostly repeat its name. */
export function EpisodeDates({
  episodes,
  withPlays = true,
  t,
}: {
  episodes: AiredEpisode[];
  /** False for episodes shared by several songs, where one song's plays would mislead. */
  withPlays?: boolean;
  t: HighlightText;
}) {
  return (
    <ol className="space-y-1">
      {episodes.map((episode) => (
        <li key={episode.id} className="flex items-baseline justify-between gap-3">
          <Link
            href={episodePath(episode.id, episode.airDate)}
            title={episode.title}
            className="tabular-nums hover:underline"
          >
            {airDate(episode.airDate)}
          </Link>
          {withPlays && episode.plays > 1 && (
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {t("panel.times", { count: episode.plays })}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
