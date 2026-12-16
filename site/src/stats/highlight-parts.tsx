import Link from "next/link";
import type { getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { airDate } from "@/i18n/format";
import { Details } from "@/shared/details";
import { artistPath, episodePath, songPath } from "@/shared/urls";
import { cn } from "@/shared/utils";
import type { AiredEpisode } from "@/stats/aired-in";
import type { Decade, Share } from "@/stats/highlights";
import type { ShowSong } from "@/stats/queries";

export type HighlightText = Awaited<ReturnType<typeof getTranslations<"highlights">>>;

/** A share for a percent message, which says "<1%" for a share that would round to 0%;
 * `smallest` is what the message rounds to. */
export function percentOf(share: number, smallest = 0.01) {
  return { share, under: share > 0 && share < smallest / 2 ? "yes" : "no" };
}

export function Card({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2 rounded-lg border p-4 text-sm">
      <div>
        <h3 className="font-heading font-semibold">{title}</h3>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      {children}
    </div>
  );
}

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

/** Songs with how often each aired, for a panel; `byline` adds each song's artist. */
export function SongPlays({
  songs,
  plays,
  byline = false,
}: {
  songs: ShowSong[];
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
export function EpisodeDates({ episodes, t }: { episodes: AiredEpisode[]; t: HighlightText }) {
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
          {episode.plays > 1 && (
            <span className="shrink-0 text-muted-foreground tabular-nums">
              {t("panel.times", { count: episode.plays })}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

export function SongName({ song }: { song: ShowSong }) {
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

/** The largest shares get a colour of their own; the rest are counted together as others. */
const SERIES = ["bg-series-1", "bg-series-2", "bg-series-3", "bg-series-4", "bg-series-5"];
const OTHERS = "bg-muted-foreground/40";

/** One bar split by share, the largest few in colour and the rest together, above the list
 * that names them. Its widths are of the shares' sum when they add up past the whole, as
 * countries do, since a song can count for more than one. */
export function Shares({ shares: listed, t }: { shares: Share[]; t: HighlightText }) {
  const total = Math.max(
    1,
    listed.reduce((sum, entry) => sum + entry.share, 0),
  );
  const others = listed.slice(SERIES.length).reduce((sum, entry) => sum + entry.share, 0);
  const segments = [
    ...listed.slice(0, SERIES.length).map((entry, index) => ({
      key: entry.name,
      share: entry.share,
      colour: SERIES[index],
      title: t("namedShare", { name: entry.name, ...percentOf(entry.share) }),
    })),
    ...(others > 0
      ? [
          {
            key: "others",
            share: others,
            colour: OTHERS,
            title: t("otherShare", percentOf(others)),
          },
        ]
      : []),
  ];
  return (
    <div className="space-y-3">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded bg-muted" aria-hidden>
        {segments.map((segment) => (
          <div
            key={segment.key}
            title={segment.title}
            className={cn("h-full first:rounded-l last:rounded-r", segment.colour)}
            style={{ width: `${(segment.share / total) * 100}%` }}
          />
        ))}
      </div>
      <Ranked>
        {listed.map((entry, index) => (
          <Entry
            key={entry.name}
            name={
              <span className="flex min-w-0 items-start gap-2">
                <span
                  aria-hidden
                  className={cn("mt-1 size-2.5 shrink-0 rounded-sm", SERIES[index] ?? OTHERS)}
                />
                <span>{entry.name}</span>
              </span>
            }
            value={t("share", percentOf(entry.share))}
          />
        ))}
      </Ranked>
    </div>
  );
}

export interface Bar {
  key: string;
  /** Under the bar, e.g. "80s". */
  short: string;
  /** Its full name, e.g. "1980s", for the table screen readers get. */
  name: string;
  /** Shown on hover, e.g. "1980s: 12 airings". */
  title: string;
  value: number;
  opens?: Opened;
}

/** Bars of airings, their height their count; the table beside them is for screen readers. */
export function Bars({ bars, column, t }: { bars: Bar[]; column: string; t: HighlightText }) {
  const most = Math.max(...bars.map((bar) => bar.value));
  return (
    <>
      <div className="flex h-28 items-end gap-0.5">
        {bars.map((bar) => {
          const column = (
            <>
              <span className="flex w-full flex-1 items-end">
                <span
                  className="mx-auto block w-full max-w-8 rounded-t bg-primary/70 group-hover:bg-primary group-data-popup-open:bg-primary"
                  style={{ height: `${(bar.value / most) * 100}%` }}
                />
              </span>
              <span className="pt-1 text-center text-[10px] text-muted-foreground">
                {bar.short}
              </span>
            </>
          );
          const className = "group flex h-full min-w-0 flex-1 flex-col";
          return bar.opens && bar.value > 0 ? (
            <Details
              key={bar.key}
              trigger={column}
              title={bar.opens.title}
              label={bar.title}
              className={className}
            >
              {bar.opens.content}
            </Details>
          ) : (
            <div key={bar.key} className={className} title={bar.title} aria-hidden>
              {column}
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th>{column}</th>
            <th>{t("airingsColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.key}>
              <td>{bar.name}</td>
              <td>{bar.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export const decadeBars = (
  found: Decade[],
  t: HighlightText,
  opens?: (decade: Decade) => Opened,
): Bar[] =>
  found.map((decade) => ({
    opens: opens?.(decade),
    key: String(decade.start),
    short: t("decade", { start: String(decade.start % 100).padStart(2, "0") }),
    name: t("decade", { start: String(decade.start) }),
    title: t("decadePlays", { start: String(decade.start), count: decade.plays }),
    value: decade.plays,
  }));

export interface Figure {
  label: string;
  value: string;
  note?: string;
}

/** A row of headline figures across the page, above the taller boxes. One chart `beside` it
 * shares the row on wide screens; two get a row of their own under it. */
export function Glance({
  title,
  figures,
  beside = [],
}: {
  title: string;
  figures: Figure[];
  beside?: ReactNode[] | ReactNode;
}) {
  const charts = (Array.isArray(beside) ? beside : [beside]).filter(Boolean);
  const alongside = charts.length === 1;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div
          className={cn(
            "space-y-3 rounded-lg border p-4 text-sm md:col-span-2",
            !alongside && "xl:col-span-3",
          )}
        >
          <h3 className="font-heading font-semibold">{title}</h3>
          <dl
            className={cn(
              "grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3",
              !alongside && "lg:grid-cols-5",
            )}
          >
            {figures.map((figure) => (
              <div key={figure.label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{figure.label}</dt>
                <dd className="font-heading text-xl font-semibold tabular-nums">{figure.value}</dd>
                {figure.note && <dd className="text-xs text-muted-foreground">{figure.note}</dd>}
              </div>
            ))}
          </dl>
        </div>
        {alongside && <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">{charts[0]}</div>}
      </div>
      {charts.length > 1 && <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{charts}</div>}
    </div>
  );
}
