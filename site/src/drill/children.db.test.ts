import { createTranslator } from "next-intl";
import { beforeAll, describe, expect, it } from "vitest";
import { ANY_SONG, type ChildScope } from "@/db/scope";
import { childrenOf } from "@/drill/children";
import { getShowById } from "@/show/queries";
import { skipWithoutDatabase } from "@/testing/db";
import {
  notLoaded,
  sampleArtistIds,
  sampleEpisodeIds,
  sampleGuestMixId,
  sampleShowId,
  sampleTrackIds,
} from "@/testing/sample";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });

describe.skipIf(skipWithoutDatabase)("children of a row", () => {
  let showId = 0;
  let episodeId = notLoaded<number>();
  let artistId = notLoaded<number>();
  let trackIds = notLoaded<number[]>();

  beforeAll(async () => {
    showId = await sampleShowId();
    episodeId = await sampleEpisodeIds(showId);
    artistId = await sampleArtistIds();
    trackIds = await sampleTrackIds((track) => `${track.artist} / ${track.title}`);
  });

  const open = (kind: "artist" | "song" | "episode", id: number, show?: number) =>
    childrenOf({ kind, id, scope: { show, ...ANY_SONG } }, t);

  it("finds a show by its id", async () => {
    expect((await getShowById(showId))?.slug).toBe("sample-show");
    expect(await getShowById(999_999)).toBeUndefined();
  });

  it("opens an artist to their songs, counting only the show's plays when scoped", async () => {
    const aretha = artistId("aretha-franklin");
    const everywhere = await open("artist", aretha);
    expect(everywhere?.rows.map((row) => [row.title, row.count])).toEqual([
      ["Somebody To Love", "2 plays"],
    ]);
    const onShow = await open("artist", aretha, showId);
    expect(onShow?.rows.map((row) => [row.title, row.count])).toEqual([
      ["Somebody To Love", "1 play"],
    ]);
    expect(onShow?.rows[0]?.node).toEqual({
      kind: "song",
      id: expect.any(Number),
      scope: { show: showId, ...ANY_SONG },
    });
    expect(onShow?.rows[0]?.image).toMatch(/^https:/);
    expect(onShow?.rows[0]?.artists).toEqual([
      { href: "/artists/aretha-franklin", name: "Aretha Franklin" },
    ]);
  });

  it("opens a song to the episodes it aired in, keeping to the show when scoped", async () => {
    const [cover = 0] = trackIds("Aretha Franklin / Somebody To Love");
    const everywhere = await open("song", cover);
    expect(everywhere?.rows.map((row) => row.title)).toEqual(["Jan 20, 2026", "Dec 5, 2025"]);
    expect(everywhere?.rows[0]).toMatchObject({
      detail: "Not part of a show · Sample Show - guest-mix",
      at: "appears at ≈\u00a00:00",
    });
    const onShow = await open("song", cover, showId);
    expect(onShow?.rows.map((row) => [row.title, row.count, row.at])).toEqual([
      ["Dec 5, 2025", undefined, "appears at ≈\u00a040:00"],
    ]);
    expect(onShow?.rows[0]?.node).toEqual({
      kind: "episode",
      id: expect.any(Number),
      scope: { show: showId, ...ANY_SONG },
    });
  });

  it("opens an episode to its songs in airing order, noting missing clips", async () => {
    const incomplete = await open("episode", episodeId("2026-01-09"), showId);
    expect(incomplete?.rows.map((row) => [row.at, row.title])).toEqual([
      ["appears at ≈\u00a05:00", "Somebody To Love (Live)"],
      ["appears at ≈\u00a020:00", "Кукавица"],
    ]);
    expect(incomplete?.note).toBe("Possibly incomplete: some songs may be missing.");
    expect(incomplete?.rows[1]?.node).toEqual({
      kind: "song",
      id: expect.any(Number),
      scope: { show: showId, ...ANY_SONG },
    });
    expect(incomplete?.rows[1]).toMatchObject({
      image: expect.stringMatching(/^https:/),
      artists: [{ href: expect.stringMatching(/^\/artists\//), name: "Цеца" }],
    });
    const twice = await open("episode", episodeId("2025-12-05"));
    const keys = twice?.rows.map((row) => row.key) ?? [];
    expect(new Set(keys).size).toBe(keys.length);
    expect(twice?.note).toBeUndefined();
    expect(twice?.empty).toBeUndefined();
  });

  it("has nothing for what doesn't exist or can't be opened", async () => {
    expect(await open("artist", 999_999)).toBeNull();
    expect(await open("song", 999_999)).toBeNull();
    expect(await open("episode", 999_999)).toBeNull();
    expect(await open("episode", episodeId("2026-01-16"))).toBeNull();
    expect(await open("artist", artistId("queen"), 999_999)).toBeNull();
  });

  it("keeps an artist's songs to the scope's dates and genres, and passes the scope on", async () => {
    const queen = artistId("queen");
    const titles = (found: Awaited<ReturnType<typeof childrenOf>>) =>
      found?.rows.map((row) => row.title);
    const all = await open("artist", queen, showId);
    expect(titles(all)).toEqual(["Somebody To Love", "Somebody To Love (Live)"]);
    const rock = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, ...ANY_SONG, genres: ["Rock"] } },
      t,
    );
    expect(titles(rock)).toEqual(titles(all));
    expect(rock?.rows[0]?.node?.scope).toEqual({ show: showId, ...ANY_SONG, genres: ["Rock"] });
    const jazz = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, ...ANY_SONG, genres: ["Jazz"] } },
      t,
    );
    expect(jazz?.rows).toEqual([]);
    const late = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, ...ANY_SONG, from: "2099-01-01" } },
      t,
    );
    expect(late?.rows).toEqual([]);
    // The live take has no known release year, so any year range leaves it out.
    const released = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, ...ANY_SONG, releasedFrom: 1976 } },
      t,
    );
    expect(titles(released)).toEqual(["Somebody To Love"]);
    const tooEarly = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, ...ANY_SONG, releasedTo: 1975 } },
      t,
    );
    expect(tooEarly?.rows).toEqual([]);
  });

  it("keeps an artist's songs to a picked song, or to those crediting a picked artist", async () => {
    const queen = artistId("queen");
    const pickedBy = (picked: ChildScope) =>
      childrenOf({ kind: "artist", id: queen, scope: picked }, t).then((found) =>
        found?.rows.map((row) => row.title),
      );
    const scope = { show: showId, ...ANY_SONG };
    const all = await childrenOf({ kind: "artist", id: queen, scope }, t);
    const live = all?.rows.find((row) => row.title === "Somebody To Love (Live)")?.node?.id;
    expect(await pickedBy({ ...scope, track: live })).toEqual(["Somebody To Love (Live)"]);
    expect(await pickedBy({ ...scope, creditedWith: queen })).toEqual([
      "Somebody To Love",
      "Somebody To Love (Live)",
    ]);
    expect(await pickedBy({ ...scope, creditedWith: artistId("aretha-franklin") })).toEqual([]);
  });

  it("keeps picked episodes to the show's, and a range to the air days in it", async () => {
    const queen = artistId("queen");
    const live = episodeId("2026-01-09");
    const scoped = (scope: Partial<ChildScope>) =>
      childrenOf({ kind: "artist", id: queen, scope: { show: showId, ...ANY_SONG, ...scope } }, t);
    const picked = await scoped({ episodes: [live, await sampleGuestMixId(), 999_999] });
    expect(picked?.rows.map((row) => row.title)).toEqual(["Somebody To Love (Live)"]);
    expect(picked?.rows[0]?.node?.scope?.episodes).toEqual([live]);
    const strangers = await scoped({ episodes: [999_999] });
    expect(strangers?.rows[0]?.node?.scope?.episodes).toBeUndefined();
    const wide = await scoped({ from: "2000-01-01", to: "2099-12-31" });
    const range = wide?.rows[0]?.node?.scope;
    expect(range?.from).not.toBe("2000-01-01");
    expect(range?.to).not.toBe("2099-12-31");
    expect(wide?.rows.map((row) => row.title)).toEqual(
      (await open("artist", queen, showId))?.rows.map((row) => row.title),
    );
  });
});
