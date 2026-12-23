import { beforeAll, describe, expect, it } from "vitest";
import {
  airedAlongside,
  airedInTurn,
  airingsByYear,
  artistStats,
  endedEpisodes,
  episodeEnds,
  episodeLinks,
  neighbours,
  playedTogether,
  scopeEpisodes,
  songStats,
  turnEpisodes,
} from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { notLoaded, sampleEpisodeIds, sampleGuestMixId, sampleShowId } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("stats for a scope", () => {
  let show = 0;
  let episodeId = notLoaded<number>();
  const plays = async (scope: Parameters<typeof songStats>[0]) =>
    Object.fromEntries((await songStats(scope)).map((song) => [song.title, song.plays]));
  /** The recording of the song with this "Artist / Title". */
  const recordingOf = async (song: string) => {
    const found = (await songStats({ series: show })).find(
      (s) => `${s.artist} / ${s.title}` === song,
    );
    if (!found) throw new Error(`no song "${song}" on the sample show`);
    return found.recording;
  };

  beforeAll(async () => {
    show = await sampleShowId();
    episodeId = await sampleEpisodeIds(show);
  });

  it("counts only the analysed episodes aired in a range, newest first", async () => {
    const range = { series: show, from: "2026-01-01", to: "2026-12-31" };
    expect((await scopeEpisodes(range)).map((episode) => episode.airDate)).toEqual([
      "2026-02-13",
      "2026-02-06",
      "2026-01-09",
    ]);
    expect(await plays(range)).toEqual({
      "Red Right Hand": 1,
      "Somebody To Love": 1,
      "Somebody To Love (Live)": 1,
      Кукавица: 2,
      "Me and Giuliani Down by the School Yard": 1,
      "Ne lomite mi bagrenje": 1,
    });
  });

  it("counts every show, and guest mixes, when no show is given", async () => {
    const aretha = async (scope: Parameters<typeof songStats>[0]) =>
      (await songStats(scope)).find((song) => song.artist === "Aretha Franklin")?.plays;
    expect(await aretha({ series: show })).toBe(1);
    expect(await aretha({})).toBe(2);
  });

  it("gives song and artist rows their countries and images, and songs their dates", async () => {
    const songs = await songStats({ series: show });
    expect(songs.find((song) => song.title === "Red Right Hand")).toMatchObject({
      firstAired: "2025-11-07",
      lastAired: "2026-02-13",
      firstReleased: null,
    });
    expect(songs.find((song) => song.title === "Ne lomite mi bagrenje")?.firstReleased).toBe(
      "1985",
    );
    const countries = (title: string) => songs.find((song) => song.title === title)?.countries;
    expect(countries("Ne lomite mi bagrenje")).toEqual(["RS", "YU"]);
    expect(countries("Texas Sun")).toEqual(["US"]);
    expect(countries("Red Right Hand")).toEqual([]);
    const artists = await artistStats({ series: show });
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
    // With neither, nothing: the page draws a placeholder.
    expect(photo("!!!")).toBeNull();
  });

  it("counts only picked episodes, and nothing when none is picked", async () => {
    const [january] = await scopeEpisodes({ series: show, from: "2026-01-09", to: "2026-01-09" });
    const picked = { series: show, episodes: [january?.id ?? 0] };
    expect(Object.keys(await plays(picked)).sort()).toEqual([
      "Somebody To Love (Live)",
      "Кукавица",
    ]);
    expect(await artistStats({ episodes: [] })).toEqual([]);
  });

  it("counts nothing for picks the rest of the scope leaves out", async () => {
    for (const leftOut of [
      { series: show, from: "2026-01-01", episodes: [episodeId("2025-11-07")] },
      { series: show, episodes: [await sampleGuestMixId()] },
      { series: show, episodes: [episodeId("2026-01-16")] },
    ]) {
      expect(await songStats(leftOut)).toEqual([]);
      expect(await scopeEpisodes(leftOut)).toEqual([]);
    }
  });

  it("pairs songs aired together in more than one episode, most often first", async () => {
    // Кукавица aired with both in one episode only, which doesn't make a pair.
    const queen = await recordingOf("Queen / Somebody To Love");
    const cave = await recordingOf("Nick Cave & The Bad Seeds / Red Right Hand");
    const pair = { first: queen, second: cave, episodes: 2 };
    expect(await playedTogether({ series: show }, null, 10)).toEqual([pair]);
    expect(await playedTogether({ series: show }, null, 0)).toEqual([]);
    expect(await playedTogether({ series: show, episodes: [] }, null, 10)).toEqual([]);
    // Pairs are kept to the given songs before the limit, not after it.
    expect(await playedTogether({ series: show }, [queen, cave], 1)).toEqual([pair]);
    expect(await playedTogether({ series: show }, [queen], 10)).toEqual([]);
    expect(await playedTogether({ series: show }, [], 10)).toEqual([]);
  });

  it("pairs songs aired one straight after the other in more than one episode, in that order", async () => {
    const queen = await recordingOf("Queen / Somebody To Love");
    const cave = await recordingOf("Nick Cave & The Bad Seeds / Red Right Hand");
    const turn = { first: queen, second: cave, episodes: 2 };
    expect(await airedInTurn({ series: show }, null, 10)).toEqual([turn]);
    expect(await airedInTurn({ series: show }, null, 0)).toEqual([]);
    expect(await airedInTurn({ series: show, episodes: [] }, null, 10)).toEqual([]);
    expect(await airedInTurn({ series: show }, [queen, cave], 10)).toEqual([turn]);
    expect(await airedInTurn({ series: show }, [cave], 10)).toEqual([]);
    expect(await airedInTurn({ series: show }, [], 10)).toEqual([]);
    const both = [
      { episode: episodeId("2025-11-07"), count: 1 },
      { episode: episodeId("2026-02-13"), count: 1 },
    ].toSorted((a, b) => a.episode - b.episode);
    expect(await turnEpisodes({ series: show }, queen, cave)).toEqual(both);
    expect(await turnEpisodes({ series: show }, cave, queen)).toEqual([]);
    expect(await turnEpisodes({ series: show, from: "2026-01-01" }, queen, cave)).toEqual([
      { episode: episodeId("2026-02-13"), count: 1 },
    ]);
  });

  it("tells what aired with one song: by year, right before and after, and alongside", async () => {
    const songs = await songStats({ series: show });
    const named = new Map(songs.map((song) => [song.recording, `${song.title} – ${song.artist}`]));
    const name = (found: { recording: string; count: number }[]) =>
      found.map(({ recording, count }) => [named.get(recording), count]);
    const hand = songs.find((song) => song.title === "Red Right Hand")?.recording ?? "";

    expect(await airingsByYear({ series: show }, [hand])).toEqual([
      { year: 2025, count: 2 },
      { year: 2026, count: 1 },
    ]);
    const around = await neighbours({ series: show }, hand, null, 10);
    expect(name(around.before)).toEqual([
      ["Somebody To Love – Queen", 2],
      ["Texas Sun – Khruangbin & Leon Bridges", 1],
    ]);
    expect(name(around.after).toSorted()).toEqual([
      ["Texas Sun – Khruangbin & Leon Bridges", 1],
      ["Кукавица – Цеца", 1],
    ]);
    expect(name(await airedAlongside({ series: show }, [hand], null, 10))).toEqual([
      ["Somebody To Love – Queen", 2],
    ]);
    expect(await airedAlongside({ series: show }, [hand], [hand], 10)).toEqual([]);
    expect(await airedAlongside({ series: show }, [], null, 10)).toEqual([]);
    const limited = await neighbours({ series: show }, hand, null, 1);
    expect(name(limited.before)).toEqual([["Somebody To Love – Queen", 2]]);
    expect(name(limited.after)).toHaveLength(1);
    // Kept to one song, a list of one still finds it below the top.
    const texas = songs.find((song) => song.title === "Texas Sun")?.recording ?? "";
    const filtered = await neighbours({ series: show }, hand, [texas], 1);
    expect(name(filtered.before)).toEqual([["Texas Sun – Khruangbin & Leon Bridges", 1]]);
    expect(name(filtered.after)).toEqual([["Texas Sun – Khruangbin & Leon Bridges", 1]]);
    const links = (await episodeLinks({ series: show }))
      .filter((link) => link.recording === hand)
      .toSorted((a, b) => a.episode - b.episode);
    expect(links).toEqual(
      ["2025-11-07", "2025-12-05", "2026-02-13"].map((day) => ({
        recording: hand,
        episode: episodeId(day),
        plays: 1,
      })),
    );
    const texasSun = await recordingOf("Khruangbin & Leon Bridges / Texas Sun");
    expect(
      (await episodeLinks({ series: show })).filter((link) => link.recording === texasSun),
    ).toEqual([{ recording: texasSun, episode: episodeId("2025-12-05"), plays: 2 }]);
    expect(await airingsByYear({ series: show }, [])).toEqual([]);
  });

  it("counts the episodes each song opened and closed, by when its airing started", async () => {
    const songs = await songStats({ series: show });
    const named = new Map(songs.map((song) => [song.recording, `${song.artist} / ${song.title}`]));
    const endsIn = async (scope: Parameters<typeof episodeEnds>[0]) =>
      (await episodeEnds(scope))
        .map(({ recording, opened, closed }) => [named.get(recording), opened, closed])
        .toSorted();
    const ends = await endsIn({ series: show });
    expect(ends.toSorted()).toEqual(
      [
        ["!!! / Me and Giuliani Down by the School Yard", 1, 0],
        ["Aretha Franklin / Somebody To Love", 0, 1],
        ["Khruangbin & Leon Bridges / Texas Sun", 1, 0],
        ["Nick Cave & The Bad Seeds / Red Right Hand", 0, 1],
        ["Queen / Somebody To Love", 2, 0],
        ["Queen / Somebody To Love (Live)", 1, 0],
        ["Đorđe Balašević / Ne lomite mi bagrenje", 0, 1],
        ["Цеца / Кукавица", 0, 2],
      ].toSorted(),
    );
    expect(await endsIn({ series: show, from: "2026-02-13" })).toEqual([
      ["Queen / Somebody To Love", 1, 0],
      ["Цеца / Кукавица", 0, 1],
    ]);
    expect(await episodeEnds({ series: show, episodes: [] })).toEqual([]);
    const cukavica = await recordingOf("Цеца / Кукавица");
    expect(await endedEpisodes({ series: show }, cukavica, "closed")).toHaveLength(2);
    expect(await endedEpisodes({ series: show }, cukavica, "opened")).toEqual([]);
    expect(await endedEpisodes({ series: show, from: "2026-02-13" }, cukavica, "closed")).toEqual([
      episodeId("2026-02-13"),
    ]);
  });
});
