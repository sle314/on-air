import { beforeAll, describe, expect, it } from "vitest";
import {
  airedArtistsBySlugs,
  artistBySlug,
  artistSongs,
  artistsWithPage,
  creditedArtistSlugs,
  getArtist,
  mostAiredArtistSlugs,
} from "@/artist/queries";
import { liveArtistSlugs } from "@/live/queries";
import { artistStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { notLoaded, sampleArtistIds, sampleShowId } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("artists", () => {
  let show = 0;
  let artistId = notLoaded<number>();

  beforeAll(async () => {
    show = await sampleShowId();
    artistId = await sampleArtistIds();
  });

  it("gives an artist credited only on a recording's other copy its plays, as the show page does", async () => {
    const leon = await getArtist(artistId("leon-bridges"));
    expect(leon).toMatchObject({ plays: 2, songs: 1, episodes: 1, firstAired: "2025-12-05" });
    const onShowPage = (await artistStats({ series: show })).find((a) => a.name === "Leon Bridges");
    expect(onShowPage?.plays).toBe(leon?.plays);
  });

  it("gives artists their countries, a former state they released songs in last", async () => {
    expect((await getArtist(artistId("цеца")))?.countries).toEqual(["RS"]);
    expect((await getArtist(artistId("djordje-balasevic")))?.countries).toEqual(["RS", "YU"]);
    expect((await getArtist(artistId("leon-bridges")))?.countries).toEqual(["US"]);
    expect((await getArtist(artistId("artist")))?.countries).toEqual([]);
  });

  it("gives an artist its photo and credit, else a song's release cover, else its scan's, else neither", async () => {
    expect((await getArtist(artistId("djordje-balasevic")))?.photo).toEqual({
      url: "https://upload.wikimedia.org/sample/400px-balasevic.jpg",
      logo: false,
      pageUrl: "https://commons.wikimedia.org/wiki/File:Balasevic_sample.jpg",
      author: "Sample Author",
      licence: "CC BY-SA 3.0",
      licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0",
    });
    expect(await getArtist(artistId("цеца"))).toMatchObject({
      photo: null,
      songCover: "https://is1-ssl.mzstatic.com/image/thumb/sample/cc/400x400cc.jpg",
    });
    expect(await getArtist(artistId("khruangbin"))).toMatchObject({
      photo: null,
      songCover: "https://coverartarchive.org/release/sample/1-500.jpg",
    });
    expect(await getArtist(artistId("artist"))).toMatchObject({
      name: "!!!",
      photo: null,
      songCover: null,
    });
  });

  it("counts as having a page every aired artist and every band whose concerts are loaded", async () => {
    const pages = await artistsWithPage();
    expect(pages.toSorted()).toEqual(
      [...new Set([...(await creditedArtistSlugs()), ...(await liveArtistSlugs())])].toSorted(),
    );
    expect(pages).toContain("the-sample-band");
  });

  it("splits a credit without the store's id into the artists it names", async () => {
    expect(await artistBySlug("khruangbin-leon-bridges")).toBeUndefined();
    expect(await artistBySlug("leon-bridges")).toBe(artistId("leon-bridges"));
  });

  it("opens artists with non-Latin names or names that fold to nothing, with their main show", async () => {
    expect(await getArtist(artistId("цеца"))).toMatchObject({
      nameKey: "цеца",
      plays: 3,
      mainShow: "sample-show",
    });
    expect(await getArtist(artistId("artist"))).toMatchObject({ nameKey: "!!!", plays: 1 });
  });

  it("ranks an artist's songs, keeping a live take apart", async () => {
    const songs = await artistSongs(artistId("queen"));
    expect(songs.map((s) => [s.title, s.plays])).toEqual([
      ["Somebody To Love", 2],
      ["Somebody To Love (Live)", 1],
    ]);
  });

  it("keeps two artists of one name apart, each at an address of its own", async () => {
    expect(await artistBySlug("queen")).toBe(artistId("queen"));
    expect(await artistBySlug("queen-2")).toBe(artistId("queen-2"));
    const first = await getArtist(artistId("queen"));
    const second = await getArtist(artistId("queen-2"));
    expect(first).toMatchObject({ name: "Queen", slug: "queen", countries: ["GB"], plays: 3 });
    expect(second).toMatchObject({
      name: "Queen",
      slug: "queen-2",
      countries: ["AU"],
      plays: 1,
      mainShow: null,
    });
    expect(second?.id).not.toBe(first?.id);
    expect((await artistSongs(artistId("queen-2"))).map((song) => song.title)).toEqual([
      "Crown Jewels",
    ]);
  });

  it("lists the most aired artists first, ties by address", async () => {
    expect(await mostAiredArtistSlugs(3)).toEqual(["nick-cave-the-bad-seeds", "queen", "цеца"]);
    expect((await mostAiredArtistSlugs(100)).toSorted()).toEqual(
      (await creditedArtistSlugs()).toSorted(),
    );
  });

  it("finds the aired artists a list of addresses names, counted as everywhere else", async () => {
    const wanted = ["queen-2", "nick-cave-the-bad-seeds"];
    const found = await airedArtistsBySlugs([...wanted, "the-sample-band", "no-such-artist"]);
    const stats = (await artistStats({})).filter((artist) => wanted.includes(artist.slug));
    expect(found.toSorted((a, b) => a.slug.localeCompare(b.slug))).toEqual(
      stats
        .map(({ countries: _countries, ...summary }) => summary)
        .toSorted((a, b) => a.slug.localeCompare(b.slug)),
    );
    expect(found).toHaveLength(2);
    expect(await airedArtistsBySlugs([])).toEqual([]);
  });
});
