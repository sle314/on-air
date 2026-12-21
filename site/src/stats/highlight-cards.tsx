import type { ReactNode } from "react";
import type { MonthCount, Streak, YearAge } from "@/stats/airing-highlights";
import {
  agesCardView,
  decadesCardView,
  evergreensCardView,
  newcomersCardView,
  streaksCardView,
} from "@/stats/highlight-cards.helpers";
import { AiredSpan } from "@/stats/highlight-cards.style";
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
                  <AiredSpan>{entry.aired}</AiredSpan>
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

/** Each song's longest run of episodes in a row, with the days it ran between. */
export function StreaksCard({ found, t }: { found: Streak[]; t: HighlightText }) {
  const entries = streaksCardView(found, t);
  return (
    <Card title={t("streaks")} note={t("streaksNote")}>
      <Ranked>
        {entries.map((entry) => (
          <Entry
            key={entry.song.recording}
            name={
              <>
                <SongName song={entry.song} />
                <AiredSpan>{entry.aired}</AiredSpan>
              </>
            }
            value={entry.value}
            opens={entry.opens}
          />
        ))}
      </Ranked>
    </Card>
  );
}

/** Songs aired for the first time, a bar a month. */
export function NewcomersCard({ found, t }: { found: MonthCount[]; t: HighlightText }) {
  const view = newcomersCardView(found, t);
  return (
    <Card title={t("newcomers")} note={t("newcomersNote")}>
      <Bars bars={view.bars} column={t("monthColumn")} valueColumn={t("newSongsColumn")} t={t} />
    </Card>
  );
}

/** The typical age of what aired, a bar a year. */
export function AgesCard({ found, t }: { found: YearAge[]; t: HighlightText }) {
  const view = agesCardView(found, t);
  return (
    <Card title={t("ages")} note={t("agesNote")}>
      <Bars bars={view.bars} column={t("yearColumn")} valueColumn={t("ageColumn")} t={t} />
    </Card>
  );
}
