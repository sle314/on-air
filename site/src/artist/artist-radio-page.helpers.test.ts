import { describe, expect, it } from "vitest";
import { artistRadioPageView } from "@/artist/artist-radio-page.helpers";
import type { ArtistShow, ArtistSong } from "@/artist/queries";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const show = (id: number): ArtistShow => ({
  id,
  slug: `show-${id}`,
  name: `Show ${id}`,
  plays: 3,
  songs: 2,
  episodes: 2,
  firstAired: "2026-01-05",
  lastAired: "2026-02-01",
});

const song: ArtistSong = {
  trackId: 9,
  slug: "balkan",
  title: "Balkan",
  artist: "Azra",
  songKey: "azra|balkan",
  coverUrl: null,
  edition: null,
  artists: [],
  plays: 2,
  lastAired: "2026-02-01",
  firstReleased: null,
  genre: null,
  label: null,
};

describe("artistRadioPageView", () => {
  it("opens the most played show, its songs opening to that show's episodes", () => {
    const view = artistRadioPageView(
      [
        { show: show(1), songs: [song] },
        { show: show(2), songs: [] },
      ],
      t,
    );
    expect(view.empty).toBe(false);
    expect(view.shows.map((part) => [part.name, part.open, part.href])).toEqual([
      ["Show 1", true, "/shows/show-1"],
      ["Show 2", false, "/shows/show-2"],
    ]);
    expect(view.shows[0]?.facts).toBe(
      'units.plays {"count":3} · units.songs {"count":2} · units.episodes {"count":2} · ' +
        'artist.playedFrom {"first":"Jan 5, 2026","last":"Feb 1, 2026"}',
    );
    expect(view.shows[0]?.rows[0]?.node).toEqual({
      kind: "song",
      id: 9,
      scope: expect.objectContaining({ series: 1 }),
    });
  });

  it("says when no show played the artist", () => {
    expect(artistRadioPageView([], t)).toEqual({ empty: true, shows: [] });
  });
});
