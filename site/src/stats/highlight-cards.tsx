import type { ReactNode } from "react";
import { airDate } from "@/i18n/format";
import type { AiredIn } from "@/stats/aired-in";
import { Bars, decadeBars } from "@/stats/highlight-charts";
import { Card } from "@/stats/highlight-layout";
import {
  Entry,
  EpisodeDates,
  type HighlightText,
  type Opened,
  Ranked,
  SongName,
  SongPlays,
} from "@/stats/highlight-lists";
import type { Decade } from "@/stats/highlights";
import type { ShowSong } from "@/stats/queries";

/** The panel a song's count opens: the episodes it aired in. */
export const episodesPanel = (song: ShowSong, aired: AiredIn, t: HighlightText): Opened => ({
  title: t("panel.episodesWith", { name: song.title }),
  content: <EpisodeDates episodes={aired.get(song.recording) ?? []} t={t} />,
});

/** Airings by decade, each bar opening the songs `songsIn` gives for it. */
export function DecadesCard({
  found,
  songsIn,
  plays,
  byline = false,
  t,
  children,
}: {
  found: Decade[];
  songsIn: (start: number) => ShowSong[];
  plays: (count: number) => string;
  byline?: boolean;
  t: HighlightText;
  children?: ReactNode;
}) {
  return (
    <Card title={t("decades")} note={t("decadesNote")}>
      <Bars
        bars={decadeBars(found, t, (decade) => ({
          title: t("panel.decadeSongs", { start: String(decade.start) }),
          content: <SongPlays songs={songsIn(decade.start)} plays={plays} byline={byline} />,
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
  aired,
  plays,
  dated = false,
  t,
}: {
  songs: ShowSong[];
  aired: AiredIn;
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
            opens={episodesPanel(song, aired, t)}
          />
        ))}
      </Ranked>
    </Card>
  );
}
