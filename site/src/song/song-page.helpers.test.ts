import { describe, expect, it } from "vitest";
import type { Song, SongEpisode, SongVersion } from "@/song/queries";
import { songPageView } from "@/song/song-page.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const song: Song = {
  recording: "r1",
  trackId: 1,
  slug: "balkan",
  title: "Balkan",
  artist: "Azra",
  album: null,
  coverUrl: null,
  songKey: "azra balkan",
  countries: [],
  firstReleased: null,
};

const episode = (id: number, showSlug: string | null, plays: number): SongEpisode => ({
  id,
  title: `Episode ${id}`,
  airDate: "2026-03-01",
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "https://example.com",
  showSlug,
  showName: showSlug,
  plays,
  firstS: 60,
});

const version: SongVersion = {
  trackId: 2,
  slug: "balkan-live",
  title: "Balkan (Live)",
  artist: "Azra",
  songKey: "azra balkan live",
  coverUrl: null,
  artists: [],
  plays: 4,
};

const azra = { id: 1, name: "Azra", nameKey: "azra", slug: "azra" };
const view = (fields: Partial<Parameters<typeof songPageView>[0]>) =>
  songPageView({ song, artists: [], episodes: [], versions: [], t, tc, ...fields });

describe("songPageView", () => {
  it("counts the song's plays, and with its other versions' only when it has some", () => {
    const one = view({ episodes: [episode(1, "a", 1)] });
    expect(one).toMatchObject({
      plays: 'units.plays {"count":1}',
      episodes: 'units.episodes {"count":1}',
      allVersions: null,
      versions: null,
    });
    const several = view({
      episodes: [episode(1, "a", 2), episode(2, "b", 1)],
      versions: [version],
    });
    expect(several).toMatchObject({
      plays: 'units.plays {"count":3}',
      episodes: 'units.episodes {"count":2}',
      allVersions: ' · song.allVersions {"count":7}',
    });
    expect(several.versions).toHaveLength(1);
  });

  it("opens the highlights of the show that played it most, the first by name on a tie", () => {
    const href = (episodes: SongEpisode[]) =>
      new URL(view({ episodes, artists: [azra] }).highlightsHref ?? "", "https://x").searchParams;
    expect(href([episode(1, "a", 1), episode(2, "b", 1), episode(3, "b", 1)]).get("show")).toBe(
      "b",
    );
    expect(href([episode(1, "b", 2), episode(2, "a", 2)]).get("show")).toBe("a");
    expect(view({ episodes: [episode(1, null, 3)] }).highlightsHref).toBeNull();
  });

  it("names the song and its first credited artist in the highlights' address", () => {
    const href = view({ episodes: [episode(1, "a", 1)], artists: [azra] }).highlightsHref;
    expect(new URL(href ?? "", "https://x").searchParams.get("artist")).toBe("Azra");
    expect(new URL(href ?? "", "https://x").searchParams.get("song")).toBe("Balkan – Azra");
  });

  it("gives its countries and release year as one line, none when it has neither", () => {
    expect(view({}).origin).toBeNull();
    expect(
      view({ song: { ...song, countries: ["YU", "RS"], firstReleased: "1982-05" } }).origin,
    ).toBe('former.YU · Serbia · song.firstReleased {"year":"1982"}');
  });

  it("sets the album off before the plays only when there is one", () => {
    expect(view({}).album).toBeNull();
    expect(view({ song: { ...song, album: "Sunčana strana ulice" } }).album).toBe(
      'song.album {"album":"Sunčana strana ulice"} · ',
    );
  });

  it("links its credited artists, each after the first set off, none when none are", () => {
    expect(view({}).artists).toBeNull();
    expect(
      view({ artists: [azra, { ...azra, id: 2, name: "Queen", slug: "queen" }] }).artists,
    ).toEqual([
      { href: "/artists/azra", name: "Azra", separated: false },
      { href: "/artists/queen", name: "Queen", separated: true },
    ]);
  });
});
