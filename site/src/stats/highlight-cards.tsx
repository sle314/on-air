import type { ReactNode } from "react";
import { airDate } from "@/i18n/format";
import { Bars, decadeBars } from "@/stats/highlight-charts";
import { Card } from "@/stats/highlight-layout";
import { Entry, type HighlightText, type Opened, Ranked, SongName } from "@/stats/highlight-lists";
import type { Decade } from "@/stats/highlights";
import type { SongStat } from "@/stats/queries";

/** The panel a song's count opens: the episodes it aired in. */
export const songPanel = (song: SongStat, t: HighlightText): Opened => ({
  title: t("panel.episodesWith", { name: song.title }),
  subject: { panel: "song", rec: song.recording },
});

/** Airings by decade, each bar opening the most played songs from it. */
export function DecadesCard({
  found,
  t,
  children,
}: {
  found: Decade[];
  t: HighlightText;
  children?: ReactNode;
}) {
  return (
    <Card title={t("decades")} note={t("decadesNote")}>
      <Bars
        bars={decadeBars(found, t, (decade) => ({
          title: t("panel.decadeSongs", { start: String(decade.start) }),
          subject: { panel: "decade", start: decade.start },
        }))}
        column={t("decadeColumn")}
        t={t}
      />
      {children}
    </Card>
  );
}

/** Songs back after the longest time; `dated` adds each one's first and last airing. */
export function EvergreensCard({
  songs,
  plays,
  dated = false,
  t,
}: {
  songs: SongStat[];
  plays: (count: number) => string;
  dated?: boolean;
  t: HighlightText;
}) {
  return (
    <Card title={t("evergreens")} note={t("evergreensNote")}>
      <Ranked>
        {songs.map((song) => (
          <Entry
            key={song.recording}
            name={
              dated ? (
                <>
                  <SongName song={song} />
                  <span className="block text-xs text-muted-foreground">
                    {t("span", { first: airDate(song.firstAired), last: airDate(song.lastAired) })}
                  </span>
                </>
              ) : (
                <SongName song={song} />
              )
            }
            value={plays(song.plays)}
            opens={songPanel(song, t)}
          />
        ))}
      </Ranked>
    </Card>
  );
}
