import type { ReactNode } from "react";
import { decadesCardView, evergreensCardView } from "@/stats/highlight-cards.helpers";
import { EvergreenAired } from "@/stats/highlight-cards.style";
import { Bars } from "@/stats/highlight-charts";
import { Card } from "@/stats/highlight-layout";
import { Entry, Ranked, SongName } from "@/stats/highlight-lists";
import type { HighlightText } from "@/stats/highlight-lists.helpers";
import type { Decade } from "@/stats/highlights";
import type { SongStat } from "@/stats/queries";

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
  const view = decadesCardView(found, t);
  return (
    <Card title={t("decades")} note={t("decadesNote")}>
      <Bars bars={view.bars} column={t("decadeColumn")} t={t} />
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
  const entries = evergreensCardView(songs, plays, t);
  return (
    <Card title={t("evergreens")} note={t("evergreensNote")}>
      <Ranked>
        {entries.map((entry) => (
          <Entry
            key={entry.song.recording}
            name={
              dated ? (
                <>
                  <SongName song={entry.song} />
                  <EvergreenAired>{entry.aired}</EvergreenAired>
                </>
              ) : (
                <SongName song={entry.song} />
              )
            }
            value={entry.value}
            opens={entry.opens}
          />
        ))}
      </Ranked>
    </Card>
  );
}
