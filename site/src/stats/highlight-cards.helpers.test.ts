import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { airDate } from "@/i18n/format";
import { decadesCardView, evergreensCardView, songPanel } from "@/stats/highlight-cards.helpers";
import { songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "highlights" });

const krug = songStat("Krug", {
  recording: "r1",
  plays: 4,
  firstAired: "2024-05-01",
  lastAired: "2026-02-13",
});

describe("songPanel", () => {
  it("opens the episodes a song aired in", () => {
    expect(songPanel(krug, t)).toEqual({
      title: t("panel.episodesWith", { name: "Krug" }),
      subject: { panel: "song", rec: "r1" },
    });
  });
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
  it("gives each song its airing span, plays and panel", () => {
    const [entry] = evergreensCardView([krug], (count) => `${count} plays`, t);
    expect(entry).toEqual({
      song: krug,
      aired: t("span", { first: airDate("2024-05-01"), last: airDate("2026-02-13") }),
      value: "4 plays",
      opens: songPanel(krug, t),
    });
  });
});
