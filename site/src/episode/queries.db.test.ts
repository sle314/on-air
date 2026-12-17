import { beforeAll, describe, expect, it } from "vitest";
import {
  type EpisodeSummary,
  episodeAddresses,
  getEpisode,
  incompleteEpisodes,
  newestEpisodeAddresses,
  showEpisodeList,
  tracklist,
} from "@/episode/queries";
import { skipWithoutDatabase } from "@/testing/db";
import { sampleShowId } from "@/testing/sample";

describe.skipIf(skipWithoutDatabase)("episodes", () => {
  let episodes: EpisodeSummary[] = [];
  const aired = (day: string) => {
    const episode = episodes.find((e) => e.airDate === day);
    if (!episode) throw new Error(`no episode aired ${day}`);
    return episode.id;
  };

  beforeAll(async () => {
    episodes = await showEpisodeList(await sampleShowId());
  });

  it("lists every listed episode of a show, with its hosted address", () => {
    expect(episodes).toHaveLength(6);
    expect(episodes.map((e) => e.title)).not.toContain("Sample Show - guest-mix");
    expect(episodes.every((e) => e.url.startsWith("https://www.mixcloud.com/"))).toBe(true);
  });

  it("lists the incomplete episodes newest first, guest mixes without a show among them", async () => {
    expect(await incompleteEpisodes()).toEqual([
      expect.objectContaining({
        title: "Sample Show - guest-mix",
        airDate: "2026-01-20",
        showSlug: null,
        showName: null,
        failed: 1,
        failedAt: [300],
      }),
      expect.objectContaining({
        airDate: "2026-01-09",
        showSlug: "sample-show",
        showName: "Sample Show",
        failed: 3,
        failedAt: [540, 1980, 2040],
      }),
    ]);
  });

  it("gives an episode its show, link and how far analysis got", async () => {
    expect(await getEpisode(aired("2026-01-09"))).toMatchObject({
      showSlug: "sample-show",
      url: "https://www.mixcloud.com/sample/09012026/",
      analysed: true,
      incomplete: true,
      clips: 120,
      failed: 3,
    });
    expect(await getEpisode(aired("2026-01-16"))).toMatchObject({ analysed: false, clips: null });
    expect(await getEpisode(999_999)).toBeUndefined();
  });

  it("lists songs in the order they aired, each airing once", async () => {
    const songs = await tracklist(aired("2025-12-05"));
    expect(songs.map((s) => [s.startS, s.title])).toEqual([
      [0, "Texas Sun"],
      [900, "Red Right Hand"],
      [1800, "Texas Sun"],
      [2400, "Somebody To Love"],
    ]);
    // A copy known only by name links to the same song as the identified one.
    expect(new Set(songs.filter((s) => s.title === "Texas Sun").map((s) => s.trackId)).size).toBe(
      1,
    );
  });

  it("has no songs for an episode not analysed", async () => {
    expect(await tracklist(aired("2026-01-16"))).toEqual([]);
  });

  it("lists a few episodes newest first, an undated one by the day it was published", async () => {
    expect((await newestEpisodeAddresses(3)).map((e) => e.airDate)).toEqual([
      "2026-02-13",
      "2026-02-06",
      "2026-01-20",
    ]);
    const all = await newestEpisodeAddresses(100);
    expect(all.toSorted((a, b) => a.id - b.id)).toEqual(
      (await episodeAddresses()).toSorted((a, b) => a.id - b.id),
    );
  });
});
