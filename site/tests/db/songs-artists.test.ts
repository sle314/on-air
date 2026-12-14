import { beforeAll, describe, expect, it } from "vitest";
import { artistSongs, getArtist } from "@/db/queries/artists";
import { getShow } from "@/db/queries/shows";
import { getSong, songAirings, songArtists, songVersions } from "@/db/queries/songs";
import { topArtists } from "@/db/queries/stats";
import { query, skipWithoutDatabase, testAdminUrl } from "./helpers";

describe.skipIf(skipWithoutDatabase)("songs and artists", () => {
  const trackIds = new Map<string, number[]>();
  const artistIds = new Map<string, number>();
  const tracks = (title: string) => trackIds.get(title) ?? [];
  const artistId = (name: string) => artistIds.get(name) ?? 0;

  beforeAll(async () => {
    const url = testAdminUrl();
    for (const row of await query<{ id: string; title: string }>(
      url,
      "select id, title from tracks order by id",
    )) {
      trackIds.set(row.title, [...tracks(row.title), Number(row.id)]);
    }
    for (const row of await query<{ id: string; name: string }>(
      url,
      "select id, name from artists",
    )) {
      artistIds.set(row.name, Number(row.id));
    }
  });

  it("opens the same song from any copy of a recording", async () => {
    const [identified, nameOnly] = tracks("Texas Sun");
    expect(nameOnly).toBeDefined();
    const fromIdentified = await getSong(identified ?? 0);
    expect(await getSong(nameOnly ?? 0)).toEqual(fromIdentified);
    expect(fromIdentified).toMatchObject({
      title: "Texas Sun",
      songKey: "khruangbin leon bridges|texas sun",
    });
    expect(await getSong(999_999)).toBeUndefined();
  });

  it("credits a song's identified artists, without the combined name of an unsplit copy", async () => {
    const song = await getSong(tracks("Texas Sun")[0] ?? 0);
    const names = (await songArtists(song?.recording ?? "")).map((artist) => artist.name);
    expect(names).toEqual(["Khruangbin", "Leon Bridges"]);
  });

  it("shows a song's other versions by the same artist, never another artist's song", async () => {
    const songs = await Promise.all(tracks("Somebody To Love").map((id) => getSong(id)));
    const queen = songs.find((song) => song?.artist === "Queen");
    const aretha = songs.find((song) => song?.artist === "Aretha Franklin");
    const versions = await songVersions(queen?.recording ?? "");
    expect(versions.map((v) => [v.title, v.airings])).toEqual([["Somebody To Love (Live)", 1]]);
    expect(await songVersions(aretha?.recording ?? "")).toEqual([]);
    const live = await getSong(versions[0]?.trackId ?? 0);
    expect((await songVersions(live?.recording ?? "")).map((v) => v.title)).toEqual([
      "Somebody To Love",
    ]);
  });

  it("lists every airing, dating an undated episode by when it was published", async () => {
    const texasSun = await getSong(tracks("Texas Sun")[0] ?? 0);
    expect(
      (await songAirings(texasSun?.recording ?? "")).map((a) => [a.airDate, a.startS]),
    ).toEqual([
      ["2025-12-05", 0],
      ["2025-12-05", 1800],
    ]);
    const undated = await getSong(tracks("Ne lomite mi bagrenje")[0] ?? 0);
    expect((await songAirings(undated?.recording ?? ""))[0]?.airDate).toBe("2026-02-06");
  });

  it("marks an airing outside any show", async () => {
    const aretha = await getSong(tracks("Somebody To Love")[0] ?? 0);
    const airings = await songAirings(aretha?.recording ?? "");
    expect(aretha?.artist).toBe("Aretha Franklin");
    expect(airings.map((a) => a.showSlug)).toEqual([null, "sample-show"]);
  });

  it("gives an artist credited only on a recording's other copy its plays, as the show page does", async () => {
    const leon = await getArtist(artistId("Leon Bridges"));
    expect(leon).toMatchObject({ airings: 2, songs: 1, episodes: 1, firstAired: "2025-12-05" });
    const show = await getShow("sample-show");
    const onShowPage = (await topArtists(show?.id ?? 0)).find((a) => a.name === "Leon Bridges");
    expect(onShowPage?.airings).toBe(leon?.airings);
  });

  it("has no page for an artist the site never credits", async () => {
    expect(await getArtist(artistId("Khruangbin & Leon Bridges"))).toBeUndefined();
  });

  it("opens artists with non-Latin names or names that fold to nothing", async () => {
    expect(await getArtist(artistId("Цеца"))).toMatchObject({ nameKey: "цеца", airings: 2 });
    expect(await getArtist(artistId("!!!"))).toMatchObject({ nameKey: "", airings: 1 });
  });

  it("ranks an artist's songs, keeping a live take apart", async () => {
    const songs = await artistSongs(artistId("Queen"));
    expect(songs.map((s) => [s.title, s.airings])).toEqual([
      ["Somebody To Love", 2],
      ["Somebody To Love (Live)", 1],
    ]);
  });
});
