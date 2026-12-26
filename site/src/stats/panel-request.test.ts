import { describe, expect, it } from "vitest";
import { searchParamsOf } from "@/shared/urls";
import {
  type PanelSubject,
  panelBase,
  panelUrl,
  parsePanelRequest,
  RADIO_PANELS,
} from "@/stats/panel-request";
import { parseStatsQuery, statsParams } from "@/stats/stats-query";

const query = (text: string) => parseStatsQuery(searchParamsOf(new URLSearchParams(text)));
const parse = (panel: string, text: string) => parsePanelRequest(panel, new URLSearchParams(text));

/** One of each kind: a new kind of popover doesn't compile here until it has one. */
const eachKind: { [P in PanelSubject["panel"]]: Extract<PanelSubject, { panel: P }> } = {
  artist: { panel: "artist", id: 12 },
  decade: { panel: "decade", start: 1980 },
  song: { panel: "song", rec: "isrc:X1" },
  alongside: { panel: "alongside", rec: "isrc:X1" },
  pair: { panel: "pair", rec: "name:a & b|c+d #1 % ž", with: "name:e=f?g/h" },
  streak: { panel: "streak", rec: "isrc:X1" },
  end: { panel: "end", rec: "isrc:X1", side: "closed" },
  turn: { panel: "turn", rec: "isrc:X1", with: "isrc:X2" },
  year: { panel: "year", year: 2025 },
  share: { panel: "share", of: "label", name: "Jugoton & Co / 1 = 2?" },
  month: { panel: "month", month: "2025-03" },
  age: { panel: "age", year: 2026 },
  spread: { panel: "spread", id: 7, of: "countries" },
};
const subjects: PanelSubject[] = Object.values(eachKind);

/** The request a popover's address is read back as. */
function roundTrip(base: string, subject: PanelSubject) {
  const url = new URL(panelUrl(RADIO_PANELS, base, subject), "http://localhost");
  const panel = url.pathname.replace("/api/highlights/", "");
  return parsePanelRequest(panel, url.searchParams);
}

describe("parsePanelRequest", () => {
  it("reads each panel's subject beside the page's query", () => {
    const show = "show=sample-show";
    expect(parse("artist", `${show}&id=12`)?.subject).toEqual({ panel: "artist", id: 12 });
    expect(parse("decade", `${show}&start=1980`)?.subject).toEqual({
      panel: "decade",
      start: 1980,
    });
    expect(parse("decade", `${show}&start=0`)?.subject).toEqual({ panel: "decade", start: 0 });
    expect(parse("song", `${show}&rec=isrc:X1`)?.subject).toEqual({
      panel: "song",
      rec: "isrc:X1",
    });
    expect(parse("pair", `${show}&rec=a&with=b`)?.subject).toEqual({
      panel: "pair",
      rec: "a",
      with: "b",
    });
    expect(parse("alongside", `${show}&rec=a`)?.subject).toEqual({ panel: "alongside", rec: "a" });
    expect(parse("end", `${show}&rec=a&side=opened`)?.subject).toEqual({
      panel: "end",
      rec: "a",
      side: "opened",
    });
    expect(parse("share", `${show}&of=genre&name=Rock`)?.subject).toEqual({
      panel: "share",
      of: "genre",
      name: "Rock",
    });
    expect(parse("month", `${show}&month=2025-12`)?.subject).toEqual({
      panel: "month",
      month: "2025-12",
    });
    expect(parse("spread", `${show}&id=7&of=years`)?.subject).toEqual({
      panel: "spread",
      id: 7,
      of: "years",
    });
    expect(parse("artist", `${show}&id=12&country=GB&except=1`)?.query).toEqual(
      query(`${show}&country=GB&except=1`),
    );
  });

  it("refuses an address no popover has", () => {
    for (const [panel, text] of [
      ["episode", "show=s&id=1"],
      ["artist", "show=s"],
      ["artist", "show=s&id=0"],
      ["artist", "show=s&id=12-queen"],
      ["artist", "show=s&id=1234567890123456"],
      ["decade", "show=s&start=1985"],
      ["decade", "show=s&start=19800"],
      ["decade", "show=s&start=-10"],
      ["song", "show=s"],
      ["song", "show=s&rec="],
      ["pair", "show=s&rec=a"],
      ["alongside", "rec=a"],
      ["end", "show=s&rec=a&side=middle"],
      ["turn", "show=s&with=b"],
      ["year", "show=s&year=twenty"],
      ["share", "show=s&of=mood&name=x"],
      ["share", "show=s&of=genre"],
      ["month", "show=s&month=2025-13"],
      ["month", "show=s&month=2025-3"],
      ["spread", "show=s&id=7&of=moods"],
      ["spread", "show=s&id=x&of=years"],
    ] as const) {
      expect(parse(panel, text)).toBeNull();
    }
  });
});

describe("panelUrl", () => {
  it("is read back as the page's query and the popover's subject", () => {
    const q = query(
      "show=sample-show&from=2026-01-01&e=9&e=4&country=RS&country=YU&except=1&genre=Rock&rfrom=1970&song=Red Right Hand",
    );
    for (const subject of subjects) {
      expect(roundTrip(panelBase(q), subject)).toEqual({ subject, query: q });
    }
  });

  it("names its subject apart from every field of a stats query", () => {
    const every = query(
      "show=s&from=2026-01-01&to=2026-02-01&e=1&q=x&artist=A&song=S&genre=G&rfrom=1970&rto=1980&country=GB&except=1",
    );
    const names = new Set(statsParams(every).keys());
    expect(names.size).toBe(12);
    for (const subject of subjects) {
      for (const name of new URL(
        panelUrl(RADIO_PANELS, "", subject),
        "http://localhost",
      ).searchParams.keys()) {
        expect(names.has(name)).toBe(false);
      }
    }
  });
});
