import { describe, expect, it } from "vitest";
import { findPicked } from "@/stats/focus";
import type { ShowArtist, ShowSong } from "@/stats/queries";

const artist = (id: number, name: string, nameKey: string, plays: number): ShowArtist => ({
  id,
  name,
  nameKey,
  slug: nameKey,
  countries: [],
  plays,
  songs: 1,
  lastAired: "2026-01-01",
  imageUrl: null,
});

const song = (title: string, by: ShowArtist, plays: number): ShowSong => ({
  recording: title,
  trackId: 1,
  slug: title,
  title,
  artist: by.name,
  songKey: title,
  coverUrl: null,
  artists: [{ id: by.id, name: by.name, nameKey: by.nameKey, slug: by.slug }],
  countries: [],
  plays,
  episodes: plays,
  firstAired: "2026-01-01",
  lastAired: "2026-01-01",
  firstReleased: null,
  genre: null,
  label: null,
});

const ekv = artist(1, "Ekatarina Velika", "ekatarina velika", 3);
const azra = artist(2, "Azra", "azra", 5);
const songs = [song("Zemlja", ekv, 1), song("Krug", ekv, 2), song("Balkan", azra, 5)];
const artists = [ekv, azra];

describe("findPicked", () => {
  it("finds an artist however its name is typed, with its songs, rank and share", () => {
    const picked = findPicked("ekatarina  VELIKA", null, songs, artists);
    expect(picked.song).toBeNull();
    expect(picked.focus).toMatchObject({
      kind: "artist",
      artist: { name: "Ekatarina Velika" },
      standing: { rank: 2, of: 2, share: 3 / 8 },
    });
    expect(
      picked.focus?.kind === "artist" && picked.focus.songs.map((found) => found.title),
    ).toEqual(["Krug", "Zemlja"]);
  });

  it("shows a picked song over its artist", () => {
    const picked = findPicked("Ekatarina Velika", "Krug – Ekatarina Velika", songs, artists);
    expect(picked.artist?.name).toBe("Ekatarina Velika");
    expect(picked.focus).toMatchObject({
      kind: "song",
      song: { title: "Krug" },
      standing: { rank: 2, of: 3, share: 2 / 8 },
    });
  });

  it("finds nothing for empty fields, and says which name didn't air", () => {
    expect(findPicked(null, null, songs, artists)).toMatchObject({
      focus: null,
      unknown: { artist: false, song: false },
    });
    expect(findPicked(" - ", null, songs, artists).focus).toBeNull();
    expect(findPicked("Haustor", "Nothing – Nobody", songs, artists)).toMatchObject({
      focus: null,
      unknown: { artist: true, song: true },
    });
  });
});
