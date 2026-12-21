import { airDate } from "@/i18n/format";
import type { MonthCount, Streak, YearAge } from "@/stats/airing-highlights";
import { ageBars, decadeBars, monthBars } from "@/stats/highlight-charts.helpers";
import type { HighlightText, Opened } from "@/stats/highlight-lists.helpers";
import type { Decade } from "@/stats/highlights";
import type { EpisodeEnd } from "@/stats/panel-request";
import type { SongStat } from "@/stats/queries";

/** The panel a song's count opens: the episodes it aired in. */
export const songPanel = (song: SongStat, t: HighlightText): Opened => ({
  title: t("panel.episodesWith", { name: song.title }),
  subject: { panel: "song", rec: song.recording },
});

/** The panel a song's run opens: the episodes it ran through. */
export const streakPanel = (song: SongStat, t: HighlightText): Opened => ({
  title: t("panel.streak", { name: song.title }),
  subject: { panel: "streak", rec: song.recording },
});

/** The panel an opener's or closer's count opens: the episodes it opened or closed. */
export const endPanel =
  (side: EpisodeEnd, t: HighlightText) =>
  (song: SongStat): Opened => ({
    title: t("panel.ends", { side, name: song.title }),
    subject: { panel: "end", rec: song.recording, side },
  });

/** The panel two songs aired in turn open: the episodes `first` aired straight before
 * `second` in. */
export const turnPanel = (first: SongStat, second: SongStat, t: HighlightText): Opened => ({
  title: t("panel.inTurn", { first: first.title, second: second.title }),
  subject: { panel: "turn", rec: first.recording, with: second.recording },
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
    opens: streakPanel(streak.song, t),
  }));

export const newcomersCardView = (found: MonthCount[], t: HighlightText) => ({
  bars: monthBars(found, t, (month, name) => ({
    title: t("panel.month", { month: name }),
    subject: { panel: "month", month },
  })),
});

export const agesCardView = (found: YearAge[], t: HighlightText) => ({
  bars: ageBars(found, t, (year) => ({
    title: t("panel.age", { year: String(year) }),
    subject: { panel: "age", year },
  })),
});
