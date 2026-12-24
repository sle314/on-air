import { describe, expect, it, vi } from "vitest";
import type { Artist } from "@/artist/queries";
import type { Episode } from "@/episode/queries";
import type { LiveSeries } from "@/live/queries";
import type { ShowSummary } from "@/show/queries";
import type { Song, SongEpisode } from "@/song/queries";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key} ${JSON.stringify(values)}` : key,
}));

const { artistPreview } = await import("@/artist/artist-seo");
const { episodePreview } = await import("@/episode/episode-seo");
const { pageMetadata } = await import("@/seo/metadata");
const { showPreview } = await import("@/show/show-seo");
const { songPreview } = await import("@/song/song-seo");

const song = {
  title: "Song 2",
  artist: "Blur",
  coverUrl: "https://art.example/song.jpg",
  firstReleased: "1997-04-07",
} as Song;
const artist = {
  name: "Blur",
  plays: 5,
  songs: 2,
  episodes: 4,
  photo: null,
  songCover: "https://art.example/song.jpg",
} as Artist;
const band = { name: "Blur", concerts: 12, imageUrl: "https://art.example/band.jpg" } as LiveSeries;

describe("link previews", () => {
  it("count a song's plays and episodes, with its release year", async () => {
    const episodes = [{ plays: 2 }, { plays: 1 }] as SongEpisode[];
    expect(await songPreview(song, episodes)).toEqual({
      kicker: "preview.song",
      title: "Song 2",
      line: "Blur",
      figures: [
        'units.plays {"count":3}',
        'units.episodes {"count":2}',
        'preview.released {"year":"1997"}',
      ],
      image: "https://art.example/song.jpg",
    });
  });

  it("give an artist the radio's figures, a band its concerts, and the photo before a cover", async () => {
    expect((await artistPreview(artist, band))?.figures).toEqual([
      'units.plays {"count":5}',
      'units.songs {"count":2}',
      'units.episodes {"count":4}',
      'units.concerts {"count":12}',
    ]);
    expect(await artistPreview(undefined, band)).toMatchObject({
      kicker: "preview.band",
      figures: ['units.concerts {"count":12}'],
      image: "https://art.example/band.jpg",
    });
    expect((await artistPreview(artist, undefined))?.image).toBe("https://art.example/song.jpg");
    expect(await artistPreview(undefined, undefined)).toBeUndefined();
  });

  it("name an episode's show and date, counting songs only once it is analysed", async () => {
    const episode = {
      title: "Episode 9",
      airDate: "2025-11-07",
      showName: "The Show",
      analysed: false,
      imageUrl: null,
    } as Episode;
    expect(await episodePreview(episode, [])).toMatchObject({
      kicker: "The Show",
      line: "Nov 7, 2025",
      figures: [],
    });
    expect((await showPreview({ name: "The Show", analysed: 3 } as ShowSummary)).figures).toEqual([
      'units.episodes {"count":3}',
    ]);
  });

  it("leave a drawn page's card without images, so its preview shows", async () => {
    const metadata = await pageMetadata({
      title: "Song 2",
      description: "About it",
      path: "/songs/song-2",
      image: "https://art.example/song.jpg",
      drawn: true,
    });
    expect(metadata.openGraph).not.toHaveProperty("images");
    expect(metadata.twitter).toEqual({
      card: "summary_large_image",
      title: "Song 2",
      description: "About it",
    });
    const covered = await pageMetadata({
      title: "Song 2",
      description: "",
      path: "/x",
      image: "https://art.example/song.jpg",
    });
    expect(covered.openGraph?.images).toEqual([
      { url: "https://art.example/song.jpg", alt: "Song 2" },
    ]);
  });
});
