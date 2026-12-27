import { beforeAll, describe, expect, it } from "vitest";
import {
  airedSongSlugs,
  getSong,
  mostAiredSongSlugs,
  songArtists,
  songEpisodes,
  songsBySlugs,
  songVersions,
} from "@/song/queries";
import { songStats } from "@/stats/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { notLoaded, sampleShowId, sampleTrackIds } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("songs", () => {
  let show = 0;
  let tracks = notLoaded<number[]>();

  beforeAll(async () => {
    show = await sampleShowId();
    tracks = await sampleTrackIds();
  });

  it("opens the same song from any copy, crediting only its identified artists", async () => {
    const [identified, nameOnly] = tracks("Texas Sun");
    expect(nameOnly).toBeDefined();
    const fromIdentified = await getSong(identified ?? 0);
    expect(await getSong(nameOnly ?? 0)).toEqual(fromIdentified);
    expect(fromIdentified).toMatchObject({
      title: "Texas Sun",
      songKey: "khruangbin leon bridges|texas sun",
    });
    expect(await getSong(999_999)).toBeUndefined();
    const names = (await songArtists(fromIdentified?.recording ?? "")).map((artist) => artist.name);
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
    const onShow = await songEpisodes(aretha?.recording ?? "", { series: show });
    expect(onShow.map((e) => e.showSlug)).toEqual(["sample-show"]);
  });

  it("gives song rows their single's cover over their scan's and credited artists, linking both artists of a duet once, else their artist's photo, else no cover", async () => {
    const texasSun = (await songStats({ series: show })).find((s) => s.title === "Texas Sun");
    expect(texasSun?.artists.map((a) => a.name)).toEqual(["Khruangbin", "Leon Bridges"]);
    const single = "https://coverartarchive.org/release/sample/1-500.jpg";
    expect(texasSun).toMatchObject({ plays: 2, coverUrl: single });
    expect(await getSong(texasSun?.trackId ?? 0)).toMatchObject({ coverUrl: single, photo: null });
    const [giuliani] = tracks("Me and Giuliani Down by the School Yard");
    expect((await getSong(giuliani ?? 0))?.coverUrl).toBeNull();
    const row = (await songStats({ series: show })).find((s) => s.artist === "!!!");
    expect(row?.coverUrl).toBeNull();
    const bandLogo = "https://upload.wikimedia.org/sample/400px-sample-band-logo.svg.png";
    const [liveOnly] = await songsBySlugs(["the-sample-band-sample-original"]);
    expect(liveOnly).toMatchObject({ coverUrl: bandLogo, coverLogo: true });
    expect(texasSun?.coverLogo).toBe(false);
    // The page credits the band's picture, so it gets it with its credit, apart from the cover.
    expect(await getSong(liveOnly?.trackId ?? 0)).toMatchObject({
      coverUrl: null,
      photo: { url: bandLogo, logo: true, author: "Sample Designer", licence: "Public domain" },
    });
    expect((await getSong(giuliani ?? 0))?.photo).toBeNull();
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

  it("gives where a song's earliest release came out, if known", async () => {
    const song = async (title: string) => getSong(tracks(title)[0] ?? 0);
    expect(await song("Ne lomite mi bagrenje")).toMatchObject({ firstReleasedIn: "YU" });
    expect(await song("Texas Sun")).toMatchObject({ countries: ["US"], firstReleasedIn: "GB" });
    for (const twin of tracks("Кукавица")) {
      expect(await getSong(twin)).toMatchObject({ firstReleasedIn: null });
    }
  });

  it("lists the most aired songs first, ties by address", async () => {
    expect(await mostAiredSongSlugs(3)).toEqual([
      "nick-cave-the-bad-seeds-red-right-hand",
      "aretha-franklin-somebody-to-love",
      "khruangbin-leon-bridges-texas-sun",
    ]);
    expect((await mostAiredSongSlugs(100)).toSorted()).toEqual((await airedSongSlugs()).toSorted());
  });

  it("finds the songs a list of addresses names, with their plays only when they aired", async () => {
    const liveOnly = "the-sample-band-sample-original";
    const texasSun = "khruangbin-leon-bridges-texas-sun";
    const found = await songsBySlugs([liveOnly, texasSun, "no-such-song"]);
    const stat = (await songStats({})).find((song) => song.slug === texasSun);
    expect(found.find((song) => song.slug === liveOnly)).toMatchObject({
      title: "Sample Original",
      lastPlayed: "2025-04-12",
    });
    expect(found.find((song) => song.slug === liveOnly)).not.toHaveProperty("plays");
    expect(found.filter((song) => song.slug !== liveOnly)).toEqual([
      {
        trackId: stat?.trackId,
        slug: texasSun,
        title: "Texas Sun",
        artist: stat?.artist,
        songKey: stat?.songKey,
        coverUrl: stat?.coverUrl,
        coverLogo: false,
        artists: stat?.artists,
        edition: null,
        plays: stat?.plays,
        lastAired: stat?.lastAired,
      },
    ]);
    expect(await songsBySlugs([])).toEqual([]);
  });
});
