import { beforeAll, describe, expect, it } from "vitest";
import { artistSongs, getArtist } from "@/artist/queries";
import { getShow } from "@/show/queries";
import { getSong, songArtists, songEpisodes, songVersions } from "@/song/queries";
import { artistStats, songStats } from "@/stats/queries";
import { query, skipWithoutDatabase, testAdminUrl } from "@/testing/db";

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
    expect(versions.map((v) => [v.title, v.plays])).toEqual([["Somebody To Love (Live)", 1]]);
    expect(await songVersions(aretha?.recording ?? "")).toEqual([]);
    const live = await getSong(versions[0]?.trackId ?? 0);
    expect((await songVersions(live?.recording ?? "")).map((v) => v.title)).toEqual([
      "Somebody To Love",
    ]);
  });

  it("lists each episode a song aired in once, counting its plays there", async () => {
    const texasSun = await getSong(tracks("Texas Sun")[0] ?? 0);
    const episodes = await songEpisodes(texasSun?.recording ?? "");
    expect(episodes.map((e) => [e.airDate, e.plays, e.firstS])).toEqual([["2025-12-05", 2, 0]]);
    expect(episodes[0]).toMatchObject({ showSlug: "sample-show", analysed: true });
    expect(episodes[0]?.url).toMatch(/^https:/);
    const undated = await getSong(tracks("Ne lomite mi bagrenje")[0] ?? 0);
    expect((await songEpisodes(undated?.recording ?? ""))[0]?.airDate).toBe("2026-02-06");
  });

  it("marks an episode outside any show, and keeps to one show when asked", async () => {
    const aretha = await getSong(tracks("Somebody To Love")[0] ?? 0);
    expect(aretha?.artist).toBe("Aretha Franklin");
    const everywhere = await songEpisodes(aretha?.recording ?? "");
    expect(everywhere.map((e) => e.showSlug)).toEqual([null, "sample-show"]);
    const show = await getShow("sample-show");
    const onShow = await songEpisodes(aretha?.recording ?? "", { show: show?.id ?? 0 });
    expect(onShow.map((e) => e.showSlug)).toEqual(["sample-show"]);
  });

  it("gives song rows their cover and credited artists, linking both artists of a duet once", async () => {
    const show = await getShow("sample-show");
    const texasSun = (await songStats({ show: show?.id ?? 0 })).find(
      (s) => s.title === "Texas Sun",
    );
    expect(texasSun?.artists.map((a) => a.name)).toEqual(["Khruangbin", "Leon Bridges"]);
    expect(texasSun).toMatchObject({ plays: 2, coverUrl: expect.stringMatching(/^https:/) });
  });

  it("gives an artist credited only on a recording's other copy its plays, as the show page does", async () => {
    const leon = await getArtist(artistId("Leon Bridges"));
    expect(leon).toMatchObject({ plays: 2, songs: 1, episodes: 1, firstAired: "2025-12-05" });
    const show = await getShow("sample-show");
    const onShowPage = (await artistStats({ show: show?.id ?? 0 })).find(
      (a) => a.name === "Leon Bridges",
    );
    expect(onShowPage?.plays).toBe(leon?.plays);
  });

  it("gives a song its countries, former states last, and its earliest release", async () => {
    const song = async (title: string) => getSong(tracks(title)[0] ?? 0);
    expect(await song("Ne lomite mi bagrenje")).toMatchObject({
      countries: ["RS", "YU"],
      firstReleased: "1985",
    });
    expect(await song("Кукавица")).toMatchObject({ countries: ["RS"], firstReleased: "2006" });
    const queen = (await Promise.all(tracks("Somebody To Love").map((id) => getSong(id)))).find(
      (found) => found?.artist === "Queen",
    );
    expect(queen).toMatchObject({ countries: ["GB"], firstReleased: "1976-11-12" });
  });

  it("gives artists their countries, a former state they released songs in last", async () => {
    expect((await getArtist(artistId("Цеца")))?.countries).toEqual(["RS"]);
    expect((await getArtist(artistId("Đorđe Balašević")))?.countries).toEqual(["RS", "YU"]);
    expect((await getArtist(artistId("Leon Bridges")))?.countries).toEqual(["US"]);
    expect((await getArtist(artistId("!!!")))?.countries).toEqual([]);
  });

  it("gives an artist its photo and credit, and null when there is none", async () => {
    expect((await getArtist(artistId("Đorđe Balašević")))?.photo).toEqual({
      url: "https://upload.wikimedia.org/sample/400px-balasevic.jpg",
      pageUrl: "https://commons.wikimedia.org/wiki/File:Balasevic_sample.jpg",
      author: "Sample Author",
      licence: "CC BY-SA 3.0",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    });
    expect((await getArtist(artistId("Цеца")))?.photo).toBeNull();
  });

  it("gives an artist the cover of its first song with one, for when it has no photo", async () => {
    expect((await getArtist(artistId("Цеца")))?.songCover).toBe(
      "https://is1-ssl.mzstatic.com/image/thumb/sample/cc/400x400cc.jpg",
    );
  });

  it("gives an artist the show it aired in most", async () => {
    expect((await getArtist(artistId("Цеца")))?.mainShow).toBe("sample-show");
  });

  it("has no page for an artist the site never credits", async () => {
    expect(await getArtist(artistId("Khruangbin & Leon Bridges"))).toBeUndefined();
  });

  it("opens artists with non-Latin names or names that fold to nothing", async () => {
    expect(await getArtist(artistId("Цеца"))).toMatchObject({ nameKey: "цеца", plays: 2 });
    expect(await getArtist(artistId("!!!"))).toMatchObject({ nameKey: "", plays: 1 });
  });

  it("ranks an artist's songs, keeping a live take apart", async () => {
    const songs = await artistSongs(artistId("Queen"));
    expect(songs.map((s) => [s.title, s.plays])).toEqual([
      ["Somebody To Love", 2],
      ["Somebody To Love (Live)", 1],
    ]);
  });
});
