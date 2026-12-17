import { beforeAll, describe, expect, it } from "vitest";
import { artistSongs, getArtist } from "@/artist/queries";
import { artistStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleArtistIds, sampleShowId } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("artists", () => {
  let show = 0;
  let artistIds = new Map<string, number>();
  const artistId = (name: string) => artistIds.get(name) ?? 0;

  beforeAll(async () => {
    show = await sampleShowId();
    artistIds = await sampleArtistIds();
  });

  it("gives an artist credited only on a recording's other copy its plays, as the show page does", async () => {
    const leon = await getArtist(artistId("Leon Bridges"));
    expect(leon).toMatchObject({ plays: 2, songs: 1, episodes: 1, firstAired: "2025-12-05" });
    const onShowPage = (await artistStats({ show })).find((a) => a.name === "Leon Bridges");
    expect(onShowPage?.plays).toBe(leon?.plays);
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
