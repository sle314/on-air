import { beforeAll, describe, expect, it } from "vitest";
import { getShow } from "@/show/queries";
import {
  airedAlongside,
  airingsByYear,
  artistStats,
  episodeLinks,
  neighbours,
  playedTogether,
  scopeEpisodes,
  songStats,
} from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";

describe.skipIf(skipWithoutDatabase)("stats for a scope", () => {
  let show = 0;
  const plays = async (scope: Parameters<typeof songStats>[0]) =>
    Object.fromEntries((await songStats(scope)).map((song) => [song.title, song.plays]));

  beforeAll(async () => {
    show = (await getShow("sample-show"))?.id ?? 0;
  });

  it("counts only the analysed episodes aired in a range, newest first", async () => {
    const range = { show, from: "2026-01-01", to: "2026-12-31" };
    expect((await scopeEpisodes(range)).map((episode) => episode.airDate)).toEqual([
      "2026-02-13",
      "2026-02-06",
      "2026-01-09",
    ]);
    expect(await plays(range)).toMatchObject({ "Red Right Hand": 1 });
  });

  it("counts every show, and guest mixes, when no show is given", async () => {
    const aretha = async (scope: Parameters<typeof songStats>[0]) =>
      (await songStats(scope)).find((song) => song.artist === "Aretha Franklin")?.plays;
    expect(await aretha({ show })).toBe(1);
    expect(await aretha({})).toBe(2);
  });

  it("gives song and artist rows their countries", async () => {
    const songs = await songStats({ show });
    const countries = (title: string) => songs.find((song) => song.title === title)?.countries;
    expect(countries("Ne lomite mi bagrenje")).toEqual(["RS", "YU"]);
    expect(countries("Texas Sun")).toEqual(["US"]);
    expect(countries("Red Right Hand")).toEqual([]);
    const artists = await artistStats({ show });
    const country = (name: string) => artists.find((artist) => artist.name === name)?.countries;
    expect(country("Đorđe Balašević")).toEqual(["RS", "YU"]);
    expect(country("Queen")).toEqual(["GB"]);
    expect(country("Aretha Franklin")).toEqual([]);
    const photo = (name: string) => artists.find((artist) => artist.name === name)?.imageUrl;
    expect(photo("Đorđe Balašević")).toBe(
      "https://upload.wikimedia.org/sample/400px-balasevic.jpg",
    );
    // Without a photo, the cover of the first of its songs that has one.
    expect(photo("Queen")).toBe("https://is1-ssl.mzstatic.com/image/thumb/sample/q1/400x400cc.jpg");
  });

  it("counts only picked episodes, and nothing when none is picked", async () => {
    const [january] = await scopeEpisodes({ show, from: "2026-01-09", to: "2026-01-09" });
    const picked = { show, episodes: [january?.id ?? 0] };
    expect(Object.keys(await plays(picked)).sort()).toEqual([
      "Somebody To Love (Live)",
      "Кукавица",
    ]);
    expect(await artistStats({ episodes: [] })).toEqual([]);
  });

  it("dates each song's first and last airing and first release", async () => {
    const songs = await songStats({ show });
    expect(songs.find((song) => song.title === "Red Right Hand")).toMatchObject({
      firstAired: "2025-11-07",
      lastAired: "2026-02-13",
      firstReleased: null,
    });
    expect(songs.find((song) => song.title === "Ne lomite mi bagrenje")?.firstReleased).toBe(
      "1985",
    );
  });

  it("pairs songs aired together in more than one episode, most often first", async () => {
    const songs = await songStats({ show });
    const titles = new Map(songs.map((song) => [song.recording, song.title]));
    const pairs = await playedTogether({ show }, 10);
    expect(pairs.length).toBeGreaterThan(0);
    for (const pair of pairs) {
      expect(pair.episodes).toBeGreaterThan(1);
      expect(pair.first < pair.second).toBe(true);
    }
    expect(pairs.map((pair) => pair.episodes)).toEqual(
      pairs.map((pair) => pair.episodes).toSorted((a, b) => b - a),
    );
    expect(pairs.flatMap((pair) => [titles.get(pair.first), titles.get(pair.second)])).toContain(
      "Red Right Hand",
    );
    expect(await playedTogether({ show, episodes: [] }, 10)).toEqual([]);
  });

  it("tells what aired with one song: by year, right before and after, and alongside", async () => {
    const songs = await songStats({ show });
    const named = new Map(songs.map((song) => [song.recording, `${song.title} – ${song.artist}`]));
    const name = (found: { recording: string; count: number }[]) =>
      found.map(({ recording, count }) => [named.get(recording), count]);
    const hand = songs.find((song) => song.title === "Red Right Hand")?.recording ?? "";

    expect(await airingsByYear({ show }, [hand])).toEqual([
      { year: 2025, count: 2 },
      { year: 2026, count: 1 },
    ]);
    const around = await neighbours({ show }, hand, 10);
    expect(name(around.before)).toEqual([
      ["Somebody To Love – Queen", 2],
      ["Texas Sun – Khruangbin & Leon Bridges", 1],
    ]);
    expect(name(around.after).toSorted()).toEqual([
      ["Texas Sun – Khruangbin & Leon Bridges", 1],
      ["Кукавица – Цеца", 1],
    ]);
    expect(name(await airedAlongside({ show }, [hand], 10))).toEqual([
      ["Somebody To Love – Queen", 2],
    ]);
    expect(await airedAlongside({ show }, [], 10)).toEqual([]);
    const links = (await episodeLinks({ show })).filter((link) => link.recording === hand);
    expect(links.reduce((sum, link) => sum + link.plays, 0)).toBe(3);
    expect(new Set(links.map((link) => link.episode)).size).toBe(links.length);
    expect(await airingsByYear({ show }, [])).toEqual([]);
  });
});
