import { beforeAll, describe, expect, it } from "vitest";
import { latestEpisodes } from "@/db/queries/episodes";
import { getShow, listShows, type ShowSummary } from "@/db/queries/shows";
import { topArtists, topRecordings } from "@/db/queries/stats";
import { skipWithoutDatabase } from "./helpers";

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

  it("counts airings per recording, merging copies and keeping versions apart", async () => {
    const songs = await topRecordings(showId);
    const airings = Object.fromEntries(songs.map((s) => [`${s.artist} / ${s.title}`, s.airings]));
    expect(songs[0]).toMatchObject({ title: "Red Right Hand", airings: 3, episodes: 3 });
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
    const songs = await topRecordings(showId);
    expect(songs.find((song) => song.title === "Ne lomite mi bagrenje")?.lastAired).toBe(
      "2026-02-06",
    );
  });

  it("credits every artist of an airing, without inventing combined ones", async () => {
    const artists = Object.fromEntries((await topArtists(showId)).map((a) => [a.name, a.airings]));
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
    const episodes = await latestEpisodes(showId);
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
