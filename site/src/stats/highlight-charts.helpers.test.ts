import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { newcomers } from "@/stats/airing-highlights";
import {
  ageBars,
  barsView,
  decadeBars,
  monthBars,
  sharesView,
} from "@/stats/highlight-charts.helpers";
import { percentOf } from "@/stats/percent";
import { songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "highlights" });

const share = (name: string, part: number) => ({ key: name, name, plays: 1, share: part });

describe("sharesView", () => {
  it("colours the first five, listed largest first, and counts the rest together as others", () => {
    const listed = ["a", "b", "c", "d", "e", "f", "g"].map((name) => share(name, 0.1));
    const view = sharesView(listed, t);
    expect(view.segments.map((segment) => [segment.key, segment.series])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 3],
      ["d", 4],
      ["e", 5],
      ["others", null],
    ]);
    const others = view.segments.find((segment) => segment.key === "others");
    expect(others?.title).toBe(t("otherShare", { share: t("share", percentOf(0.2)) }));
    expect(view.entries.find((entry) => entry.name === "f")?.series).toBeNull();
    expect(view.entries.find((entry) => entry.name === "a")).toEqual({
      name: "a",
      series: 1,
      value: t("share", percentOf(0.1)),
    });
  });

  it("sizes segments of the whole, or of their sum when that passes it, and none for none", () => {
    const whole = sharesView([share("Serbia", 0.25)], t).segments;
    expect(whole).toEqual([
      {
        key: "Serbia",
        width: "25%",
        series: 1,
        title: t("namedShare", { name: "Serbia", share: t("share", percentOf(0.25)) }),
      },
    ]);
    const over = sharesView([share("Serbia", 1), share("Croatia", 1)], t).segments;
    expect(over.map((segment) => segment.width)).toEqual(["50%", "50%"]);
    expect(sharesView([], t)).toEqual({ segments: [], entries: [] });
  });
});

describe("barsView", () => {
  const opens = { title: "Songs", subject: { panel: "decade", start: 1980 } } as const;

  it("draws each bar's height of the tallest, zero for all when nothing aired", () => {
    const view = barsView([
      { key: "a", short: "a", name: "a", title: "a", value: 4 },
      { key: "b", short: "b", name: "b", title: "b", value: 1 },
      { key: "c", short: "c", name: "c", title: "c", value: 0 },
      { key: "d", short: "d", name: "d", title: "d", value: 3 },
    ]);
    expect(view.map((bar) => bar.height)).toEqual(["100%", "25%", "0%", "75%"]);
    const silent = barsView([
      { key: "a", short: "a", name: "a", title: "a", value: 0, opens },
      { key: "b", short: "b", name: "b", title: "b", value: 0 },
    ]);
    expect(silent.map((bar) => bar.height)).toEqual(["0%", "0%"]);
    expect(JSON.stringify(silent)).not.toContain("NaN");
  });

  it("opens only a bar with airings", () => {
    const view = barsView([
      { key: "full", short: "", name: "", title: "", value: 2, opens },
      { key: "empty", short: "", name: "", title: "", value: 0, opens },
      { key: "plain", short: "", name: "", title: "", value: 2 },
    ]);
    expect(view.find((bar) => bar.key === "full")?.opens).toBe(opens);
    expect(view.find((bar) => bar.key === "empty")?.opens).toBeNull();
    expect(view.find((bar) => bar.key === "plain")?.opens).toBeNull();
  });
});

describe("decadeBars", () => {
  it("names each decade short and in full, with its airings and what it opens", () => {
    const opensDecade = (decade: { start: number }) => ({
      title: String(decade.start),
      subject: { panel: "decade", start: decade.start } as const,
    });
    const [eighties, noughties] = decadeBars(
      [
        { start: 1980, plays: 3 },
        { start: 2000, plays: 1 },
      ],
      t,
      opensDecade,
    );
    expect(eighties).toEqual({
      opens: opensDecade({ start: 1980 }),
      key: "1980",
      short: t("decade", { start: "80" }),
      name: t("decade", { start: "1980" }),
      title: t("decadePlays", { start: "1980", count: 3 }),
      value: 3,
    });
    expect(noughties?.short).toBe(t("decade", { start: "00" }));
  });
});

describe("monthBars", () => {
  it("names a year's worth of months under their bars, and only each January past that", () => {
    const [november, december] = monthBars(
      [
        { month: "2025-11", songs: 3 },
        { month: "2025-12", songs: 0 },
      ],
      t,
    );
    expect(november).toEqual({
      key: "2025-11",
      short: "Nov",
      name: "Nov 2025",
      title: t("monthNewcomers", { month: "Nov 2025", count: 3 }),
      value: 3,
    });
    expect(december?.short).toBe("Dec");
    const fourteen = newcomers([
      songStat("a", { firstAired: "2025-11-07" }),
      songStat("b", { firstAired: "2026-12-04" }),
    ]);
    const shorts = monthBars(fourteen, t).map((bar) => bar.short);
    expect(shorts.filter(Boolean)).toEqual(["2025", "2026"]);
    expect(shorts[2]).toBe("2026");
  });
});

describe("ageBars", () => {
  it("gives each year a bar as tall as its typical age", () => {
    expect(ageBars([{ year: 2026, age: 1 }], t)).toEqual([
      {
        key: "2026",
        short: "2026",
        name: "2026",
        title: t("yearAge", { year: "2026", age: 1 }),
        shown: "1 yr",
        value: 1,
      },
    ]);
  });
});
