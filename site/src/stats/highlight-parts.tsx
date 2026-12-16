import Link from "next/link";
import type { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { MoreList } from "@/shared/more-list";
import { songPath } from "@/shared/urls";
import { cn } from "@/shared/utils";
import type { Decade, Share } from "@/stats/highlights";
import type { ShowSong } from "@/stats/queries";

export type HighlightText = Awaited<ReturnType<typeof getTranslations<"highlights">>>;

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

export const Ranked = ({ children, t }: { children: ReactNode[]; t: HighlightText }) => (
  <MoreList items={children} more={t("showMore")} />
);

export function Entry({ name, value }: { name: ReactNode; value: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3">
      <span className="min-w-0 [&_a]:hover:underline">{name}</span>
      <span className="shrink-0 text-right text-muted-foreground tabular-nums">{value}</span>
    </li>
  );
}

export function SongName({ song }: { song: ShowSong }) {
  return (
    <span className="block truncate">
      <Link href={songPath(song.slug)}>{song.title}</Link>
      <span className="text-muted-foreground">
        {" · "}
        {song.artist}
      </span>
    </span>
  );
}

export function Shares({ shares: listed, t }: { shares: Share[]; t: HighlightText }) {
  return (
    <Ranked t={t}>
      {listed.map((entry) => (
        <Entry key={entry.name} name={entry.name} value={t("share", { share: entry.share })} />
      ))}
    </Ranked>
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
}

/** Bars of airings, their height their count; the table beside them is for screen readers. */
export function Bars({ bars, column, t }: { bars: Bar[]; column: string; t: HighlightText }) {
  const most = Math.max(...bars.map((bar) => bar.value));
  return (
    <>
      <div className="flex h-28 items-end gap-0.5" aria-hidden>
        {bars.map((bar) => (
          <div
            key={bar.key}
            className="group flex h-full min-w-0 flex-1 flex-col"
            title={bar.title}
          >
            <div className="flex flex-1 items-end">
              <div
                className="mx-auto w-full max-w-8 rounded-t bg-primary/70 group-hover:bg-primary"
                style={{ height: `${(bar.value / most) * 100}%` }}
              />
            </div>
            <span className="pt-1 text-center text-[10px] text-muted-foreground">{bar.short}</span>
          </div>
        ))}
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

export const decadeBars = (found: Decade[], t: HighlightText): Bar[] =>
  found.map((decade) => ({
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

/** A row of headline figures across the page, above the taller boxes; a box `beside` it
 * shares the row on wide screens. */
export function Glance({
  title,
  figures,
  beside,
}: {
  title: string;
  figures: Figure[];
  beside?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <div
        className={cn(
          "space-y-3 rounded-lg border p-4 text-sm md:col-span-2",
          !beside && "xl:col-span-3",
        )}
      >
        <h3 className="font-heading font-semibold">{title}</h3>
        <dl
          className={cn(
            "grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3",
            !beside && "lg:grid-cols-5",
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
      {beside && <div className="md:col-span-2 xl:col-span-1 [&>*]:h-full">{beside}</div>}
    </div>
  );
}
