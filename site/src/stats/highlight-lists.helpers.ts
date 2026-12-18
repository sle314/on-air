import type { getTranslations } from "next-intl/server";
import { artistPath, songPath } from "@/shared/urls";
import type { PanelSubject } from "@/stats/panel-request";
import type { SongStat } from "@/stats/queries";

export type HighlightText = Awaited<ReturnType<typeof getTranslations<"highlights">>>;

/** What a count in a list opens: a title for its panel and what the panel lists. */
export interface Opened {
  title: string;
  subject: PanelSubject;
}

/** About how many entries the list box shows before it scrolls. */
const IN_VIEW = 10;

/** Whether a ranked list has more entries than its box shows, so it scrolls. */
export const rankedView = (entries: readonly unknown[]) => ({ scrolls: entries.length > IN_VIEW });

export function songEntriesView<T extends { song: SongStat }>(
  found: T[],
  value: (entry: T) => string,
  opens?: (song: SongStat) => Opened,
) {
  return found.map((entry) => ({
    key: entry.song.recording,
    song: entry.song,
    value: value(entry),
    opens: opens?.(entry.song),
  }));
}

/** `credits` is null when no artist is linked, so the credit shows as aired. */
export function songNameView(song: SongStat) {
  return {
    href: songPath(song.slug),
    title: song.title,
    artist: song.artist,
    credits:
      song.artists.length === 0
        ? null
        : song.artists.map((artist, index) => ({
            id: artist.id,
            href: artistPath(artist.slug),
            name: artist.name,
            afterAnother: index > 0,
          })),
  };
}
