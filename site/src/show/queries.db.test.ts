import { beforeAll, describe, expect, it } from "vitest";
import { showEpisodeList } from "@/episode/queries";
import { parseTable, type TableSpec, tablePage } from "@/list/table";
import { getShow, listShows, type ShowSummary } from "@/show/queries";
import { EPISODE_TABLE, SONG_TABLE } from "@/show/table-specs";
import { artistStats, songStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";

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
    showId = show?.id ?? 0;
  });

  it("counts listed, analysed and incomplete episodes", async () => {
    expect(show).toMatchObject({ name: "Sample Show", listed: 6, analysed: 5, incomplete: 1 });
    expect(await listShows()).toHaveLength(1);
    expect(await getShow("missing")).toBeUndefined();
  });

  it("uses the latest episode's artwork when the show has none", () => {
    expect(show?.imageUrl).toContain("13022026");
  });

  it("counts plays per recording, merging copies and keeping versions apart", async () => {
    const songs = firstRows(await songStats({ show: showId }), SONG_TABLE, 10);
    const airings = Object.fromEntries(songs.map((s) => [`${s.artist} / ${s.title}`, s.plays]));
    expect(songs[0]).toMatchObject({ title: "Red Right Hand", plays: 3, episodes: 3 });
    expect(airings).toMatchObject({
      // Two copies heard back to back in one episode are one airing; another episode adds one.
      "Queen / Somebody To Love": 2,
      "Queen / Somebody To Love (Live)": 1,
      // Played twice in one episode, once as a copy known only by name.
      "Khruangbin & Leon Bridges / Texas Sun": 2,
      // Its other airing is in a guest mix outside any show.
      "Aretha Franklin / Somebody To Love": 1,
    });
  });

  it("dates an undated episode by when it was published", async () => {
    const songs = await songStats({ show: showId });
    expect(songs.find((song) => song.title === "Ne lomite mi bagrenje")?.lastAired).toBe(
      "2026-02-06",
    );
  });

  it("lists every song of the show once", async () => {
    const songs = await songStats({ show: showId });
    expect(new Set(songs.map((song) => song.trackId)).size).toBe(songs.length);
    expect(songs.find((song) => song.title === "Кукавица")?.artists).toEqual([
      expect.objectContaining({ name: "Цеца", nameKey: "цеца" }),
    ]);
  });

  it("credits every artist of an airing, without inventing combined ones", async () => {
    const stats = await artistStats({ show: showId });
    expect(stats.find((artist) => artist.name === "Queen")).toMatchObject({
      songs: 2,
      lastAired: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    const artists = Object.fromEntries(stats.map((a) => [a.name, a.plays]));
    expect(artists).toMatchObject({
      Queen: 3,
      Khruangbin: 2,
      "Leon Bridges": 2,
      Цеца: 2,
      "!!!": 1,
    });
    expect(artists).not.toHaveProperty("Khruangbin & Leon Bridges");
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
});
