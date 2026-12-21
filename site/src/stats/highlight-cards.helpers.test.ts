import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { airDate, monthName } from "@/i18n/format";
import {
  agesCardView,
  decadesCardView,
  evergreensCardView,
  newcomersCardView,
  songPanel,
  streaksCardView,
} from "@/stats/highlight-cards.helpers";
import { songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "highlights" });

const krug = songStat("Krug", {
  recording: "r1",
  plays: 4,
  firstAired: "2024-05-01",
  lastAired: "2026-02-13",
});

describe("decadesCardView", () => {
  it("opens each decade's songs from its bar", () => {
    const [bar] = decadesCardView([{ start: 1980, plays: 3 }], t).bars;
    expect(bar?.opens).toEqual({
      title: t("panel.decadeSongs", { start: "1980" }),
      subject: { panel: "decade", start: 1980 },
    });
  });
});

describe("evergreensCardView", () => {
  it("gives each song its airing span, plays and the panel of the episodes it aired in", () => {
    const [entry] = evergreensCardView([krug], (count) => `${count} plays`, t);
    expect(entry).toEqual({
      song: krug,
      aired: t("span", { first: airDate("2024-05-01"), last: airDate("2026-02-13") }),
      value: "4 plays",
      opens: {
        title: t("panel.episodesWith", { name: "Krug" }),
        subject: { panel: "song", rec: "r1" },
      },
    });
    expect(songPanel(krug, t)).toEqual(entry?.opens);
  });
});

describe("streaksCardView", () => {
  it("gives each song the days its run went between, and its length, opening its episodes", () => {
    const streak = { song: krug, episodes: 3, first: "2026-01-02", last: "2026-01-16" };
    expect(streaksCardView([streak], t)).toEqual([
      {
        song: krug,
        aired: t("span", { first: airDate("2026-01-02"), last: airDate("2026-01-16") }),
        value: t("inARow", { count: 3 }),
        opens: {
          title: t("panel.streak", { name: "Krug" }),
          subject: { panel: "streak", rec: "r1" },
        },
      },
    ]);
  });
});

describe("newcomersCardView and agesCardView", () => {
  it("open a month's new songs, and a year's songs with their age", () => {
    const [march] = newcomersCardView([{ month: "2026-03", songs: 2 }], t).bars;
    expect(march?.opens).toEqual({
      title: t("panel.month", { month: monthName("2026-03") }),
      subject: { panel: "month", month: "2026-03" },
    });
    const [year] = agesCardView([{ year: 2026, age: 31 }], t).bars;
    expect(year?.opens).toEqual({
      title: t("panel.age", { year: "2026" }),
      subject: { panel: "age", year: 2026 },
    });
  });
});
