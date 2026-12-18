import { describe, expect, it } from "vitest";
import { episodePageView } from "@/episode/episode-page.helpers";
import type { Episode, TracklistEntry } from "@/episode/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const episode: Episode = {
  id: 1,
  title: "Episode 1",
  airDate: "2026-03-01",
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "https://www.mixcloud.com/sample/episode-1/",
  showSlug: "sample show",
  showName: "Sample Show",
  clips: 10,
  failed: 0,
};

const song: TracklistEntry = {
  trackId: 1,
  slug: "balkan",
  title: "Balkan",
  artist: "Azra",
  songKey: "azra balkan",
  coverUrl: null,
  artists: [],
  startS: 120,
};

describe("episodePageView", () => {
  it("links its show, none when it is outside one", () => {
    expect(episodePageView(episode, [], t).show).toEqual({
      href: "/shows/sample%20show",
      name: "Sample Show",
    });
    expect(episodePageView({ ...episode, showSlug: null, showName: null }, [], t).show).toBeNull();
  });

  it("says where to listen to it, nowhere when its address isn't a web page", () => {
    expect(episodePageView(episode, [], t).listen).toEqual({
      href: "https://www.mixcloud.com/sample/episode-1/",
      label: 'episode.listenTo {"date":"Mar 1, 2026","host":"Mixcloud"}',
    });
    expect(episodePageView({ ...episode, url: "not a url" }, [], t).listen).toBeNull();
  });

  it("tells when its tracklist is empty", () => {
    expect(episodePageView(episode, [], t)).toMatchObject({ noSongs: true, songRows: [] });
    const listed = episodePageView(episode, [song], t);
    expect(listed.noSongs).toBe(false);
    expect(listed.songRows.map((row) => row.title)).toEqual(["Balkan"]);
  });
});
