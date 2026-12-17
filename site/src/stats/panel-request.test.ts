import { describe, expect, it } from "vitest";
import { searchParamsOf } from "@/shared/urls";
import { type PanelSubject, panelBase, panelUrl, parsePanelRequest } from "@/stats/panel-request";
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
};
const subjects: PanelSubject[] = Object.values(eachKind);

/** The request a popover's address is read back as. */
function roundTrip(base: string, subject: PanelSubject) {
  const url = new URL(panelUrl(base, subject), "http://localhost");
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
      "show=s&from=2026-01-01&to=2026-02-01&e=1&artist=A&song=S&genre=G&rfrom=1970&rto=1980&country=GB&except=1",
    );
    const names = new Set(statsParams(every, "highlights").keys());
    expect(names.size).toBe(11);
    for (const subject of subjects) {
      for (const name of new URL(panelUrl("", subject), "http://localhost").searchParams.keys()) {
        expect(names.has(name)).toBe(false);
      }
    }
  });
});
