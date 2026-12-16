import { describe, expect, it } from "vitest";
import { artistBySlug, getArtist } from "@/db/queries/artists";
import { getEpisode } from "@/db/queries/episodes";
import { artistParams, episodeParams, songParams } from "@/db/queries/routes";
import { getSong, songBySlug } from "@/db/queries/songs";
import { parseRef } from "@/lib/urls";
import { skipWithoutDatabase } from "./helpers";

const ids = (params: { ref: string }[]) => params.map(({ ref }) => parseRef(ref)?.id ?? 0);

describe.skipIf(skipWithoutDatabase)("pages built ahead", () => {
  it("names every listed episode, aired song and credited artist, each with a page", async () => {
    const [episodes, songs, artists] = await Promise.all([
      episodeParams(),
      songParams(),
      artistParams(),
    ]);
    expect(episodes).toHaveLength(7);
    expect(songs).toHaveLength(8);
    expect(artists).toHaveLength(8);
    for (const id of ids(episodes)) expect(await getEpisode(id)).toBeDefined();
    for (const { ref } of songs) {
      expect(await getSong((await songBySlug(ref)) ?? 0)).toMatchObject({ slug: ref });
    }
    for (const { ref } of artists) {
      expect(await getArtist((await artistBySlug(ref)) ?? 0)).toMatchObject({ slug: ref });
    }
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
