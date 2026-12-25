import { beforeAll, describe, expect, it } from "vitest";
import { showEpisodeList } from "@/episode/queries";
import { parseTable, type TableSpec, tablePage } from "@/list/table";
import { getShow, listShows, type ShowSummary, showsBySlugs } from "@/show/queries";
import { EPISODE_TABLE, SONG_TABLE } from "@/show/table-specs";
import { artistStats, songStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleShowId } from "@/testing/sample";

/** The first rows in the table's default order, e.g. a top 10. */
const firstRows = <Row, Sort extends string>(
  rows: Row[],
  spec: TableSpec<Row, Sort>,
  count: number,
) => tablePage(rows, parseTable({}, spec), spec, count).rows;

describe.skipIf(skipWithoutDatabase)("shows and their statistics", () => {
  let show: ShowSummary | undefined;
  let showId = 0;
  beforeAll(async () => {
    show = await getShow("sample-show");
    showId = await sampleShowId();
  });

  it("counts listed, analysed and incomplete episodes, borrowing artwork when it has none", async () => {
    expect(show).toMatchObject({
      name: "Sample Show",
      listed: 6,
      analysed: 5,
      incomplete: 1,
      // From the latest episode that has some: the latest, 13022026, has none.
      imageUrl: "https://thumbnailer.mixcloud.com/unsafe/600x600/sample/special.jpg",
    });
    expect(await getShow("missing")).toBeUndefined();
  });

  it("lists every show by name, one with nothing listed among them", async () => {
    expect((await listShows()).map((each) => each.slug)).toEqual(["empty-show", "sample-show"]);
    const empty = await getShow("empty-show");
    expect(empty).toMatchObject({
      name: "Empty Show",
      imageUrl: null,
      listed: 0,
      analysed: 0,
      incomplete: 0,
    });
    const emptyId = await sampleShowId("empty-show");
    expect(await songStats({ series: emptyId })).toEqual([]);
    expect(await artistStats({ series: emptyId })).toEqual([]);
    expect(await showEpisodeList(emptyId)).toEqual([]);
  });

  it("counts plays per recording, merging copies and keeping versions apart", async () => {
    const songs = firstRows(await songStats({ series: showId }), SONG_TABLE, 10);
    const airings = Object.fromEntries(songs.map((s) => [`${s.artist} / ${s.title}`, s.plays]));
    expect(songs[0]).toMatchObject({ title: "Red Right Hand", plays: 3, episodes: 3 });
    expect(airings).toEqual({
      "Nick Cave & The Bad Seeds / Red Right Hand": 3,
      // Two copies heard back to back in one episode are one airing; another episode adds one.
      "Queen / Somebody To Love": 2,
      "Queen / Somebody To Love (Live)": 1,
      // Played twice in one episode, once as a copy known only by name.
      "Khruangbin & Leon Bridges / Texas Sun": 2,
      // Its other airing is in a guest mix outside any show.
      "Aretha Franklin / Somebody To Love": 1,
      "Цеца / Кукавица": 2,
      "!!! / Me and Giuliani Down by the School Yard": 1,
      "Đorđe Balašević / Ne lomite mi bagrenje": 1,
    });
  });

  it("lists every song of the show once, dating an undated episode by when it was published", async () => {
    const songs = await songStats({ series: showId });
    expect(songs.find((song) => song.title === "Ne lomite mi bagrenje")?.lastAired).toBe(
      "2026-02-06",
    );
    expect(new Set(songs.map((song) => song.trackId)).size).toBe(songs.length);
    expect(songs.find((song) => song.title === "Кукавица")?.artists).toEqual([
      expect.objectContaining({ name: "Цеца", nameKey: "цеца" }),
    ]);
  });

  it("credits every artist of an airing, without inventing combined ones", async () => {
    const stats = await artistStats({ series: showId });
    expect(stats.find((artist) => artist.slug === "queen")).toMatchObject({
      songs: 2,
      lastAired: "2026-02-13",
    });
    const artists = Object.fromEntries(stats.map((a) => [a.slug, a.plays]));
    // No "Khruangbin & Leon Bridges", and no other Queen, who aired only outside the show.
    expect(artists).toEqual({
      "nick-cave-the-bad-seeds": 3,
      queen: 3,
      khruangbin: 2,
      "leon-bridges": 2,
      цеца: 2,
      "aretha-franklin": 1,
      artist: 1,
      "djordje-balasevic": 1,
    });
  });

  it("lists the latest episodes with their status", async () => {
    const episodes = firstRows(await showEpisodeList(showId), EPISODE_TABLE, 8);
    expect(episodes.map((episode) => episode.airDate)).toEqual([
      "2026-02-13",
      "2026-02-06",
      "2026-01-16",
      "2026-01-09",
      "2025-12-05",
      "2025-11-07",
    ]);
    expect(episodes[2]).toMatchObject({ analysed: false, incomplete: false });
    expect(episodes[3]).toMatchObject({ analysed: true, incomplete: true });
  });

  it("finds the radio shows a list of addresses names, never a band's concerts", async () => {
    const found = await showsBySlugs(["sample-show", "empty-show", "the-sample-band", "no-such"]);
    expect(found.toSorted((a, b) => a.slug.localeCompare(b.slug))).toEqual([
      { ...(await getShow("empty-show")), lastAired: null },
      { ...(await getShow("sample-show")), lastAired: "2026-02-13" },
    ]);
    expect(await showsBySlugs([])).toEqual([]);
  });
});
