import { airDate } from "@/i18n/format";
import type { MonthCount, Streak, YearAge } from "@/stats/airing-highlights";
import { ageBars, decadeBars, monthBars } from "@/stats/highlight-charts.helpers";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import type { Decade } from "@/stats/highlights";
import type { SongStat } from "@/stats/queries";

/** The panel a song's count opens: the episodes it aired in. */
export const songPanel = (song: SongStat, t: HighlightText): Opened => ({
  title: t("panel.episodesWith", { name: song.title }),
  subject: { panel: "song", rec: song.recording },
});

/** A bar a decade, each opening the most played songs from it. */
export const decadesCardView = (found: Decade[], t: HighlightText) => ({
  bars: decadeBars(found, t, (decade) => ({
    title: t("panel.decadeSongs", { start: String(decade.start) }),
    subject: { panel: "decade", start: decade.start },
  })),
});

export const evergreensCardView = (
  songs: SongStat[],
  plays: (count: number) => string,
  t: HighlightText,
) =>
  songs.map((song) => ({
    song,
    aired: t("span", { first: airDate(song.firstAired), last: airDate(song.lastAired) }),
    value: plays(song.plays),
    opens: songPanel(song, t),
  }));

export const streaksCardView = (found: Streak[], t: HighlightText) =>
  found.map((streak) => ({
    song: streak.song,
    aired: t("span", { first: airDate(streak.first), last: airDate(streak.last) }),
    value: t("inARow", { count: streak.episodes }),
  }));

export const newcomersCardView = (found: MonthCount[], t: HighlightText) => ({
  bars: monthBars(found, t),
});

export const agesCardView = (found: YearAge[], t: HighlightText) => ({ bars: ageBars(found, t) });
