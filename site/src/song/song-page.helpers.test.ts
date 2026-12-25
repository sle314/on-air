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
  photo: null,
  songKey: "azra balkan",
  countries: [],
  firstReleased: null,
  firstReleasedIn: null,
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
  edition: null,
  artists: [],
  plays: 4,
};

const azra = { id: 1, name: "Azra", nameKey: "azra", slug: "azra" };
const view = (fields: Partial<Parameters<typeof songPageView>[0]>) =>
  songPageView({
    song,
    artists: [],
    episodes: [],
    versions: [],
    artistPages: ["azra", "queen"],
    t,
    tc,
    ...fields,
  });

describe("songPageView", () => {
  it("counts the song's plays, and with its other versions' only when it has some, none if it never aired", () => {
    expect(view({})).toMatchObject({ radio: "song.notAired", airings: null });
    const one = view({ episodes: [episode(1, "a", 1)] });
    expect(one).toMatchObject({
      radio: 'units.plays {"count":1} · units.episodes {"count":1}',
      allVersions: null,
      versions: null,
    });
    const several = view({
      episodes: [episode(1, "a", 2), episode(2, "b", 1)],
      versions: [version],
    });
    expect(several).toMatchObject({
      radio: 'units.plays {"count":3} · units.episodes {"count":2}',
      allVersions: ' · song.allVersions {"count":7}',
    });
    expect(several.versions).toHaveLength(1);
  });

  it("opens the highlights of the show that played it most, picking the song and its first artist", () => {
    const href = (episodes: SongEpisode[]) =>
      new URL(view({ episodes, artists: [azra] }).highlightsHref ?? "", "https://x").searchParams;
    expect(href([episode(1, "a", 1), episode(2, "b", 1), episode(3, "b", 1)]).get("show")).toBe(
      "b",
    );
    expect(href([episode(1, "b", 2), episode(2, "a", 2)]).get("show")).toBe("a");
    expect(view({ episodes: [episode(1, null, 3)] }).highlightsHref).toBeNull();
    const picked = href([episode(1, "a", 1)]);
    expect([picked.get("artist"), picked.get("song")]).toEqual(["Azra", "Balkan – Azra"]);
  });

  it("gives its countries and release year as one line, and its album set off, each if known", () => {
    expect(view({}).origin).toBeNull();
    expect(
      view({ song: { ...song, countries: ["YU", "RS"], firstReleased: "1982-05" } }).origin,
    ).toBe('former.YU · Serbia · song.firstReleased {"year":"1982"}');
  });

  it("says where it first came out only when that is none of its countries", () => {
    const first = (firstReleasedIn: string, firstReleased: string | null = "1982-05") =>
      view({ song: { ...song, countries: ["RS", "YU"], firstReleased, firstReleasedIn } }).origin;
    expect(first("YU")).toBe('Serbia · former.YU · song.firstReleased {"year":"1982"}');
    expect(first("DE")).toBe(
      'Serbia · former.YU · song.firstReleasedYearIn {"year":"1982","country":"Germany"}',
    );
    expect(first("DE", null)).toBe(
      'Serbia · former.YU · song.firstReleasedIn {"country":"Germany"}',
    );
    expect(view({}).album).toBeNull();
    expect(view({ song: { ...song, album: "Sunčana strana ulice" } }).album).toBe(
      'song.album {"album":"Sunčana strana ulice"} · ',
    );
  });

  it("links its credited artists that have a page, each after the first set off", () => {
    expect(view({}).artists).toBeNull();
    expect(
      view({
        artists: [
          azra,
          { ...azra, id: 2, name: "Queen", slug: "queen" },
          { ...azra, id: 3, name: "Never aired", slug: "never-aired" },
        ],
      }).artists,
    ).toEqual([
      { key: "azra", href: "/artists/azra", name: "Azra", separated: false },
      { key: "queen", href: "/artists/queen", name: "Queen", separated: true },
      { key: "never-aired", href: null, name: "Never aired", separated: true },
    ]);
  });
});
