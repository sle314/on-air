import { beforeAll, describe, expect, it } from "vitest";
import { artistBySlug, getArtist } from "@/artist/queries";
import { getEpisode } from "@/episode/queries";
import { artistParams, episodeParams, showParams, songParams } from "@/routes/params";
import { parseRef } from "@/shared/urls";
import { getSong, songBySlug } from "@/song/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { notLoaded, sampleEpisodeIds, sampleShowId } from "@/testing/sample";

const ids = (params: { ref: string }[]) => params.map(({ ref }) => parseRef(ref)?.id ?? 0);

describe.skipIf(skipWithoutDatabase)("pages built ahead", () => {
  let episodeId = notLoaded<number>();
  beforeAll(async () => {
    episodeId = await sampleEpisodeIds(await sampleShowId());
  });

  it("names every listed episode, aired song and credited artist, each with a page", async () => {
    const [episodes, songs, artists] = await Promise.all([
      episodeParams(),
      songParams(),
      artistParams(),
    ]);
    expect(episodes).toHaveLength(7);
    expect(songs.map(({ ref }) => ref).toSorted()).toEqual([
      "aretha-franklin-somebody-to-love",
      "djordje-balasevic-ne-lomite-mi-bagrenje",
      "khruangbin-leon-bridges-texas-sun",
      "me-and-giuliani-down-by-the-school-yard",
      "nick-cave-the-bad-seeds-red-right-hand",
      "queen-crown-jewels",
      "queen-somebody-to-love",
      "queen-somebody-to-love-live",
      "цеца-кукавица",
    ]);
    expect(artists.map(({ ref }) => ref).toSorted()).toEqual([
      "aretha-franklin",
      // "!!!" folds to nothing, so its address is a placeholder word.
      "artist",
      "djordje-balasevic",
      "khruangbin",
      "leon-bridges",
      "nick-cave-the-bad-seeds",
      "queen",
      "queen-2",
      "цеца",
    ]);
    for (const id of ids(episodes)) expect(await getEpisode(id)).toBeDefined();
    for (const { ref } of songs) {
      expect(await getSong((await songBySlug(ref)) ?? 0)).toMatchObject({ slug: ref });
    }
    for (const { ref } of artists) {
      expect(await getArtist((await artistBySlug(ref)) ?? 0)).toMatchObject({ slug: ref });
    }
  });

  it("names every show, an empty one too", async () => {
    expect(await showParams()).toEqual([{ slug: "empty-show" }, { slug: "sample-show" }]);
  });

  it("names an undated episode by the day it was published", async () => {
    expect(await episodeParams()).toContainEqual({ ref: `${episodeId("2026-02-06")}-2026-02-06` });
  });

  it("gives non-Latin slugs unencoded, as route params arrive", async () => {
    const refs = (await artistParams()).map(({ ref }) => ref);
    expect(refs).toContain("цеца");
  });

  it("names artists and songs by name alone", async () => {
    const refs = [...(await artistParams()), ...(await songParams())].map(({ ref }) => ref);
    expect(refs).toContain("queen");
    expect(refs.filter((ref) => /^\d/.test(ref))).toEqual([]);
  });

  it("finds nothing for an address no artist or song has", async () => {
    expect(await artistBySlug("no-such-artist")).toBeUndefined();
    expect(await songBySlug("no-such-song")).toBeUndefined();
  });
});
