import { describe, expect, it } from "vitest";
import { getArtist } from "@/db/queries/artists";
import { getEpisode } from "@/db/queries/episodes";
import { artistParams, episodeParams, songParams } from "@/db/queries/routes";
import { getSong } from "@/db/queries/songs";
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
    for (const id of ids(songs)) expect(await getSong(id)).toBeDefined();
    for (const id of ids(artists)) expect(await getArtist(id)).toBeDefined();
  });

  it("gives non-Latin slugs unencoded, as route params arrive", async () => {
    const refs = (await artistParams()).map(({ ref }) => ref);
    expect(refs.some((ref) => ref.endsWith("-цеца"))).toBe(true);
  });
});
