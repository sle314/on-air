import { describe, expect, it } from "vitest";
import {
  episodeAddressRedirect,
  episodePageView,
  episodeRedirect,
} from "@/episode/episode-page.helpers";
import type { Episode, TracklistEntry } from "@/episode/queries";
import { airDate } from "@/i18n/format";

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
  edition: null,
  artists: [],
  startS: 120,
};

describe("episodePageView", () => {
  it("links its show and where to listen, if it has a show and a web address", () => {
    expect(episodePageView(episode, [], t)).toMatchObject({
      show: { href: "/shows/sample%20show", name: "Sample Show" },
      listen: {
        href: "https://www.mixcloud.com/sample/episode-1/",
        label: 'episode.listenTo {"date":"Mar 1, 2026","host":"Mixcloud"}',
      },
    });
    expect(episodePageView({ ...episode, showSlug: null, showName: null }, [], t).show).toBeNull();
    expect(episodePageView({ ...episode, url: "not a url" }, [], t).listen).toBeNull();
  });

  it("names its favorite by show and date, or by its title without a show", () => {
    expect(episodePageView(episode, [], t)).toMatchObject({
      favorite: { kind: "episode", ref: 1 },
      favoriteName: `favorites.episodeName ${JSON.stringify({ show: "Sample Show", date: airDate("2026-03-01") })}`,
    });
    const alone = episodePageView({ ...episode, showSlug: null, showName: null }, [], t);
    expect(alone.favoriteName).toBe("Episode 1");
  });

  it("tells when its tracklist is empty", () => {
    expect(episodePageView(episode, [], t)).toMatchObject({ noSongs: true, songRows: [] });
    const listed = episodePageView(episode, [song], t);
    expect(listed.noSongs).toBe(false);
    expect(listed.songRows.map((row) => row.title)).toEqual(["Balkan"]);
  });
});

describe("episodeRedirect", () => {
  const address = { id: 12, airDate: "2025-11-07" };

  it("leaves an episode's own address, or one that doesn't exist, alone", () => {
    expect(episodeRedirect("12-2025-11-07", address)).toBeUndefined();
    expect(episodeRedirect("12-2025-11-07", undefined)).toBeUndefined();
  });

  it("sends any other spelling of its address to its own", () => {
    for (const ref of [
      "12",
      "12-2025-11-08",
      "12-2025-11-07-x",
      "12-anything",
      "12%2D2025-11-07",
      "12%2d2025-11-07",
      "%31%32-2025-11-07",
      "12-цеца",
      encodeURIComponent("12-цеца"),
    ]) {
      expect(episodeRedirect(ref, address)).toBe("/episodes/12-2025-11-07");
    }
  });
});

describe("episodeAddressRedirect", () => {
  const asked: number[] = [];
  const airDateOf = async (id: number) => {
    asked.push(id);
    return id === 12 ? "2025-11-07" : undefined;
  };

  it("sends other addresses of an episode to its own, wrong dates included", async () => {
    expect(await episodeAddressRedirect("12-2025-11-07", airDateOf)).toBeUndefined();
    expect(await episodeAddressRedirect("12-2025-11-08", airDateOf)).toBe(
      "/episodes/12-2025-11-07",
    );
    expect(await episodeAddressRedirect("12", airDateOf)).toBe("/episodes/12-2025-11-07");
    expect(await episodeAddressRedirect("12-2025-11-07-x", airDateOf)).toBe(
      "/episodes/12-2025-11-07",
    );
    expect(await episodeAddressRedirect("99", airDateOf)).toBeUndefined();
    expect(await episodeAddressRedirect("not-an-id", airDateOf)).toBeUndefined();
    expect(await episodeAddressRedirect("12.segments/x.segment.rsc", airDateOf)).toBeUndefined();
    expect(asked).toEqual([12, 12, 12, 12, 99]);
  });
});
