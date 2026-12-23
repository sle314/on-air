import { createTranslator } from "next-intl";
import { beforeAll, describe, expect, it } from "vitest";
import { searchParamsOf } from "@/shared/urls";
import type { PanelSubject } from "@/stats/panel-request";
import type { PanelRow } from "@/stats/panel-row";
import { panelRows } from "@/stats/panels";
import { scopeEpisodes, songStats } from "@/stats/queries";
import { parseStatsQuery } from "@/stats/stats-query";
import { skipWithoutDatabase } from "@/testing/db";
import { notLoaded, sampleArtistIds, sampleShowId } from "@/testing/sample";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });
const parse = (query: string) => parseStatsQuery(searchParamsOf(new URLSearchParams(query)));

const rows = (subject: PanelSubject, query = "") =>
  panelRows({ subject, query: parse(`show=sample-show&${query}`) }, t, tc);
const texts = (found: PanelRow[] | null) =>
  found?.map((row) => [row.text, row.byline, row.value].filter(Boolean).join(" · "));

describe.skipIf(skipWithoutDatabase)("highlights panels", () => {
  /** The recording of the sample show's song "Artist / Title". */
  let rec = notLoaded<string>();
  let artistId = notLoaded<number>();

  beforeAll(async () => {
    const songs = await songStats({ series: await sampleShowId() });
    rec = (song) => {
      const found = songs.find((each) => `${each.artist} / ${each.title}` === song);
      if (!found) throw new Error(`no song "${song}" on the sample show`);
      return found.recording;
    };
    artistId = await sampleArtistIds();
  });

  const queen = () => artistId("queen");

  const pair = () =>
    ({
      panel: "pair",
      rec: rec("Queen / Somebody To Love"),
      with: rec("Nick Cave & The Bad Seeds / Red Right Hand"),
    }) as const;

  it("lists each kind of popover's rows", async () => {
    expect(texts(await rows(pair()))).toEqual(["Feb 13, 2026", "Nov 7, 2025"]);
    expect(texts(await rows({ panel: "decade", start: 1980 }))).toEqual([
      "Ne lomite mi bagrenje · Đorđe Balašević · 1 play",
    ]);
    expect(await rows({ panel: "decade", start: 1950 })).toEqual([]);
    expect(texts(await rows({ panel: "artist", id: queen() }))).toEqual([
      "Somebody To Love · 2 plays",
      "Somebody To Love (Live) · 1 play",
    ]);
    const episodes = await rows({ panel: "song", rec: rec("Queen / Somebody To Love") });
    expect(episodes?.map(({ kind, href, text, hint }) => ({ kind, href, text, hint }))).toEqual([
      {
        kind: "episode",
        href: expect.stringMatching(/^\/episodes\/\d+-2026-02-13$/),
        text: "Feb 13, 2026",
        hint: "Sample Show - 13022026",
      },
      {
        kind: "episode",
        href: expect.stringMatching(/^\/episodes\/\d+-2025-11-07$/),
        text: "Nov 7, 2025",
        hint: "Sample Show - 07112025",
      },
    ]);
  });

  it("lists the episodes of a run, of an opener or closer, and of two songs in turn", async () => {
    const hand = pair().with;
    expect(texts(await rows({ panel: "streak", rec: hand }))).toEqual([
      "Dec 5, 2025",
      "Nov 7, 2025",
    ]);
    expect(await rows({ panel: "streak", rec: rec("Цеца / Кукавица") })).toEqual([]);
    expect(texts(await rows({ panel: "end", rec: pair().rec, side: "opened" }))).toEqual([
      "Feb 13, 2026",
      "Nov 7, 2025",
    ]);
    expect(await rows({ panel: "end", rec: pair().rec, side: "closed" })).toEqual([]);
    expect(texts(await rows({ panel: "turn", rec: pair().rec, with: hand }))).toEqual([
      "Feb 13, 2026",
      "Nov 7, 2025",
    ]);
    expect(await rows({ panel: "turn", rec: hand, with: pair().rec })).toEqual([]);
    expect(texts(await rows({ panel: "year", year: 2025 }, "artist=Queen"))).toEqual([
      "Nov 7, 2025",
    ]);
  });

  it("lists the songs of a share, a month's newcomers, a year's ages and an episode's spread", async () => {
    expect(texts(await rows({ panel: "share", of: "genre", name: "Rock" }))).toEqual([
      "Somebody To Love · Queen · 2 plays",
      "Somebody To Love (Live) · Queen · 1 play",
    ]);
    expect(texts(await rows({ panel: "share", of: "country", name: "RS" }))).toEqual([
      "Кукавица · Цеца · 2 plays",
      "Ne lomite mi bagrenje · Đorđe Balašević · 1 play",
    ]);
    expect(await rows({ panel: "share", of: "label", name: "Nobody's" })).toEqual([]);
    expect(texts(await rows({ panel: "month", month: "2025-11" }))).toEqual([
      "Red Right Hand · Nick Cave & The Bad Seeds · Nov 7, 2025",
      "Somebody To Love · Queen · Nov 7, 2025",
    ]);
    // The most aired that year first, then the oldest.
    expect(texts(await rows({ panel: "age", year: 2026 }))).toEqual([
      "Кукавица · Цеца · 20 yrs",
      "Somebody To Love · Queen · 50 yrs",
      "Ne lomite mi bagrenje · Đorđe Balašević · 41 yrs",
    ]);
    const latest = (await scopeEpisodes({ series: await sampleShowId() }))[0]?.id ?? 0;
    expect(texts(await rows({ panel: "spread", id: latest, of: "years" }))).toEqual([
      "Somebody To Love · Queen · 1976",
      "Кукавица · Цеца · 2006",
    ]);
    expect(texts(await rows({ panel: "spread", id: latest, of: "countries" }))).toEqual([
      "Кукавица · Цеца · Serbia",
      "Somebody To Love · Queen · United Kingdom",
    ]);
    expect(await rows({ panel: "spread", id: 999_999, of: "years" })).toBeNull();
  });

  it("counts as the page's filters count", async () => {
    expect(await rows({ panel: "decade", start: 1980 }, "country=GB")).toEqual([]);
    expect(texts(await rows({ panel: "artist", id: queen() }, "country=GB"))).toEqual([
      "Somebody To Love · 2 plays",
      "Somebody To Love (Live) · 1 play",
    ]);
    expect(texts(await rows({ panel: "artist", id: queen() }, "from=2026-01-01"))).toEqual([
      "Somebody To Love · 1 play",
      "Somebody To Love (Live) · 1 play",
    ]);
    expect(await rows({ panel: "decade", start: 1980 }, "genre=Rock")).toEqual([]);
    expect(texts(await rows(pair(), "from=2026-01-01"))).toEqual(["Feb 13, 2026"]);
  });

  it("follows the picked artist or song", async () => {
    const byArtist = await rows({ panel: "alongside", rec: pair().with }, "artist=Queen");
    expect(texts(byArtist)).toEqual(["Feb 13, 2026", "Nov 7, 2025"]);
    const bySong = await rows(
      { panel: "alongside", rec: rec("Queen / Somebody To Love") },
      "song=Red Right Hand",
    );
    expect(texts(bySong)).toEqual(["Feb 13, 2026", "Nov 7, 2025"]);
    expect(await rows({ panel: "decade", start: 1980 }, "song=Red Right Hand")).toBeNull();
    expect(await rows({ panel: "alongside", rec: pair().rec })).toBeNull();
    // A year's episodes are a picked artist's or song's; the rest belong to every song's page.
    expect(await rows({ panel: "year", year: 2025 })).toBeNull();
    expect(await rows({ panel: "share", of: "genre", name: "Rock" }, "artist=Queen")).toBeNull();
    // A picked artist's decade songs need no byline.
    expect(texts(await rows({ panel: "decade", start: 1970 }, "artist=Queen"))).toEqual([
      "Somebody To Love · 2 plays",
    ]);
  });

  it("refuses a popover the page couldn't have", async () => {
    expect(
      await panelRows({ subject: pair(), query: parse("show=no-such-show") }, t, tc),
    ).toBeNull();
    expect(await rows({ panel: "artist", id: 999_999 })).toBeNull();
    expect(await rows({ panel: "song", rec: "isrc:NOPE" })).toBeNull();
    expect(await rows({ ...pair(), with: "isrc:NOPE" })).toBeNull();
  });
});
