import { describe, expect, it } from "vitest";
import { artistBySlug, getArtist } from "@/artist/queries";
import { getEpisode } from "@/episode/queries";
import { artistParams, episodeParams, showParams, songParams } from "@/routes/params";
import { parseRef } from "@/shared/urls";
import { getSong, songBySlug } from "@/song/queries";
import { skipWithoutDatabase } from "@/testing/db";

const ids = (params: { ref: string }[]) => params.map(({ ref }) => parseRef(ref)?.id ?? 0);
const days = (params: { ref: string }[]) => params.map(({ ref }) => ref.replace(/^\d+-/, ""));

describe.skipIf(skipWithoutDatabase)("pages built ahead", () => {
  it("names a sample of each kind of detail page, each with a page, by unencoded slug", async () => {
    const [episodes, songs, artists] = await Promise.all([
      episodeParams(),
      songParams(),
      artistParams(),
    ]);
    // Left out on purpose: e2e opens the 2025-11-07 episode, queen-crown-jewels and цеца to
    // check that a page not built ahead renders on a first visit.
    expect(days(episodes)).toEqual([
      "2026-02-13",
      "2026-02-06",
      "2026-01-20",
      "2026-01-16",
      "2026-01-09",
    ]);
    expect(songs.map(({ ref }) => ref)).toEqual([
      "nick-cave-the-bad-seeds-red-right-hand",
      "aretha-franklin-somebody-to-love",
      "khruangbin-leon-bridges-texas-sun",
      "queen-somebody-to-love",
      "цеца-кукавица",
    ]);
    expect(artists.map(({ ref }) => ref)).toEqual([
      "nick-cave-the-bad-seeds",
      "queen",
      "aretha-franklin",
      "khruangbin",
      "leon-bridges",
    ]);
    for (const id of ids(episodes)) expect(await getEpisode(id)).toBeDefined();
    for (const { ref } of songs) {
      expect(await getSong((await songBySlug(ref)) ?? 0)).toMatchObject({ slug: ref });
    }
    for (const { ref } of artists) {
      expect(await getArtist((await artistBySlug(ref)) ?? 0)).toMatchObject({ slug: ref });
    }
  });

  it("names every show, an empty one too, and finds nothing for an unknown slug", async () => {
    expect(await showParams()).toEqual([{ slug: "empty-show" }, { slug: "sample-show" }]);
    expect(await artistBySlug("no-such-artist")).toBeUndefined();
    expect(await songBySlug("no-such-song")).toBeUndefined();
  });
});
