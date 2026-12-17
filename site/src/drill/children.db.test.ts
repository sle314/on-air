import { createTranslator } from "next-intl";
import { beforeAll, describe, expect, it } from "vitest";
import { childrenOf } from "@/drill/children";
import { showEpisodeList } from "@/episode/queries";
import { getShow, getShowById } from "@/show/queries";
import { query, skipWithoutDatabase, testAdminUrl } from "@/testing/db";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });

describe.skipIf(skipWithoutDatabase)("children of a row", () => {
  let showId = 0;
  const episodeIds = new Map<string, number>();
  const artistIds = new Map<string, number>();
  const trackIds = new Map<string, number>();

  beforeAll(async () => {
    const show = await getShow("sample-show");
    showId = show?.id ?? 0;
    for (const episode of await showEpisodeList(showId))
      episodeIds.set(episode.airDate, episode.id);
    for (const row of await query<{ id: string; name: string }>(
      testAdminUrl(),
      "select id, name from artists",
    )) {
      artistIds.set(row.name, Number(row.id));
    }
    for (const row of await query<{ id: string; artist: string; title: string }>(
      testAdminUrl(),
      "select id, artist, title from tracks order by id",
    )) {
      if (!trackIds.has(`${row.artist} / ${row.title}`)) {
        trackIds.set(`${row.artist} / ${row.title}`, Number(row.id));
      }
    }
  });

  const open = (kind: "artist" | "song" | "episode", id: number, show?: number) =>
    childrenOf(show === undefined ? { kind, id } : { kind, id, scope: { show } }, t);

  it("finds a show by its id", async () => {
    expect((await getShowById(showId))?.slug).toBe("sample-show");
    expect(await getShowById(999_999)).toBeUndefined();
  });

  it("opens an artist to their songs, counting only the show's plays when scoped", async () => {
    const aretha = artistIds.get("Aretha Franklin") ?? 0;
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
      scope: { show: showId },
    });
    expect(onShow?.rows[0]?.image).toMatch(/^https:/);
    expect(onShow?.rows[0]?.artists).toEqual([
      { href: "/artists/aretha-franklin", name: "Aretha Franklin" },
    ]);
  });

  it("opens a song to the episodes it aired in, keeping to the show when scoped", async () => {
    const cover = trackIds.get("Aretha Franklin / Somebody To Love") ?? 0;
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
      scope: { show: showId },
    });
  });

  it("opens an episode to its songs in airing order, noting missing clips", async () => {
    const incomplete = await open("episode", episodeIds.get("2026-01-09") ?? 0, showId);
    expect(incomplete?.rows.map((row) => [row.at, row.title])).toEqual([
      ["appears at ≈\u00a05:00", "Somebody To Love (Live)"],
      ["appears at ≈\u00a020:00", "Кукавица"],
    ]);
    expect(incomplete?.note).toBe("Possibly incomplete: some songs may be missing.");
    expect(incomplete?.rows[1]?.node).toEqual({
      kind: "song",
      id: expect.any(Number),
      scope: { show: showId },
    });
    expect(incomplete?.rows[1]).toMatchObject({
      image: expect.stringMatching(/^https:/),
      artists: [{ href: expect.stringMatching(/^\/artists\//), name: "Цеца" }],
    });
    const twice = await open("episode", episodeIds.get("2025-12-05") ?? 0);
    const keys = twice?.rows.map((row) => row.key) ?? [];
    expect(new Set(keys).size).toBe(keys.length);
    expect(twice?.note).toBeUndefined();
    expect(twice?.empty).toBeUndefined();
  });

  it("has nothing for what doesn't exist or can't be opened", async () => {
    expect(await open("artist", 999_999)).toBeNull();
    expect(await open("song", 999_999)).toBeNull();
    expect(await open("episode", 999_999)).toBeNull();
    expect(await open("episode", episodeIds.get("2026-01-16") ?? 0)).toBeNull();
    expect(await open("artist", artistIds.get("Queen") ?? 0, 999_999)).toBeNull();
  });

  it("keeps an artist's songs to the scope's dates and genres, and passes the scope on", async () => {
    const queen = artistIds.get("Queen") ?? 0;
    const all = await open("artist", queen, showId);
    const rock = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, genres: ["Rock"] } },
      t,
    );
    expect(rock?.rows.map((row) => row.title)).toEqual(all?.rows.map((row) => row.title));
    expect(rock?.rows[0]?.node?.scope).toEqual({ show: showId, genres: ["Rock"] });
    const jazz = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, genres: ["Jazz"] } },
      t,
    );
    expect(jazz?.rows).toEqual([]);
    const late = await childrenOf(
      { kind: "artist", id: queen, scope: { show: showId, from: "2099-01-01" } },
      t,
    );
    expect(late?.rows).toEqual([]);
  });
});
