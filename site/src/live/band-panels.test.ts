import { describe, expect, it } from "vitest";
import { type BandPanelSubject, parseBandPanelRequest } from "@/live/band-panel-request";
import { bandPanelRows } from "@/live/band-panels";
import type { SetlistPlay } from "@/live/queries";
import { panelUrl } from "@/stats/panel-request";
import { concertSummary, liveSeries } from "@/testing/live-rows";
import { songStat } from "@/testing/stats-rows";

const band = liveSeries();
const concerts = [
  concertSummary({ id: 1, date: "2024-05-01", city: "Zagreb", country: "HR", venue: "Hall" }),
  concertSummary({ id: 2, date: "2025-03-01", city: "Beograd", country: "RS", venue: "Arena" }),
  concertSummary({ id: 3, date: "2025-04-01", city: "Zagreb", country: "HR", venue: "Club" }),
];
const play = (concert: number, recording: string, encore = false): SetlistPlay => ({
  concert,
  date: concerts.find((each) => each.id === concert)?.date ?? "",
  recording,
  encore,
});
const plays = [
  play(1, "a"),
  play(1, "b"),
  play(2, "b"),
  play(2, "c"),
  play(2, "a", true),
  play(3, "a"),
  play(3, "d"),
];
const songs = ["a", "b", "c", "d"].map((recording) =>
  songStat(recording, { title: recording.toUpperCase(), artist: "The Band", slug: recording }),
);
const rows = (subject: BandPanelSubject) =>
  bandPanelRows(band, subject, { concerts, plays, songs }).map((row) => row.text);

describe("bandPanelRows", () => {
  it("lists the concerts a year, place or setlist slot counted, newest first", () => {
    expect(rows({ panel: "year", year: 2025 })).toEqual(["Apr 1, 2025", "Mar 1, 2025"]);
    expect(rows({ panel: "place", of: "country", key: "HR" })).toEqual([
      "Apr 1, 2025",
      "May 1, 2024",
    ]);
    expect(rows({ panel: "place", of: "venue", key: "RS|Beograd|Arena" })).toEqual(["Mar 1, 2025"]);
    expect(rows({ panel: "slot", rec: "a", slot: "opened" })).toEqual([
      "Apr 1, 2025",
      "May 1, 2024",
    ]);
    expect(rows({ panel: "slot", rec: "a", slot: "encore" })).toEqual(["Mar 1, 2025"]);
    expect(rows({ panel: "slot", rec: "b", slot: "mainClosed" })).toEqual([]);
    expect(rows({ panel: "slot", rec: "c", slot: "mainClosed" })).toEqual(["Mar 1, 2025"]);
  });

  it("lists the songs first played in a year, linking the band's plays of each", () => {
    const debuts = bandPanelRows(band, { panel: "debut", year: 2025 }, { concerts, plays, songs });
    expect(debuts.map((row) => [row.text, row.value])).toEqual([
      ["D", "Apr 1, 2025"],
      ["C", "Mar 1, 2025"],
    ]);
    expect(debuts[0]?.href).toBe("/songs/d?band=the-band");
  });
});

describe("parseBandPanelRequest", () => {
  it("reads back the band and subject of every popover's address, and nothing else", () => {
    const subjects: BandPanelSubject[] = [
      { panel: "year", year: 2025 },
      { panel: "debut", year: 1999 },
      { panel: "place", of: "city", key: "HR|Zagreb" },
      { panel: "slot", rec: "a", slot: "mainClosed" },
    ];
    for (const subject of subjects) {
      const url = new URL(
        panelUrl("/api/band-highlights", "band=the-band&tour=7", subject),
        "http://x",
      );
      const panel = url.pathname.replace("/api/band-highlights/", "");
      expect(parseBandPanelRequest(panel, url.searchParams)).toEqual({ band: "the-band", subject });
    }
    const parse = (panel: string, search: string) =>
      parseBandPanelRequest(panel, new URLSearchParams(search));
    expect(parse("year", "year=2025")).toBeNull();
    expect(parse("slot", "band=b&rec=a&slot=middle")).toBeNull();
    expect(parse("place", "band=b&of=planet&key=x")).toBeNull();
    expect(parse("artist", "band=b&id=1")).toBeNull();
  });
});
