import { describe, expect, it } from "vitest";
import { findPicked, songsByArtist } from "@/stats/focus";
import type { ArtistStat, SongStat } from "@/stats/queries";
import { artistStat, songStat } from "@/testing/stats-rows";

const artist = (id: number, name: string, nameKey: string, plays: number): ArtistStat =>
  artistStat(name, { id, nameKey, slug: nameKey, plays });

const song = (title: string, by: ArtistStat, plays: number): SongStat =>
  songStat(title, {
    artist: by.name,
    artists: [{ id: by.id, name: by.name, nameKey: by.nameKey, slug: by.slug }],
    plays,
    episodes: plays,
  });

const ekv = artist(1, "Ekatarina Velika", "ekatarina velika", 3);
const azra = artist(2, "Azra", "azra", 5);
const songs = [song("Zemlja", ekv, 1), song("Krug", ekv, 2), song("Balkan", azra, 5)];
const artists = [ekv, azra];

describe("findPicked", () => {
  it("takes the namesake or twin recording a link names, else the first", () => {
    const other = artist(9, "Azra", "azra", 1);
    const twin = { ...song("Balkan", other, 1), recording: "twin" };
    const among = [...songs, twin];
    expect(findPicked("Azra", null, among, [azra, other], { artistId: 9 }).artist?.id).toBe(9);
    expect(findPicked("Azra", null, among, [azra, other], { artistId: 99 }).artist?.id).toBe(2);
    expect(findPicked(null, "Balkan – Azra", among, artists, { recording: "twin" }).song).toBe(
      twin,
    );
    expect(findPicked(null, "Balkan – Azra", among, artists).song?.recording).not.toBe("twin");
  });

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

  it("finds a song by its title alone, the picked artist's first, then the most played", () => {
    const covered = [...songs, song("Krug", azra, 4)];
    expect(findPicked(null, "krug", covered, artists).song).toMatchObject({
      title: "Krug",
      artist: "Azra",
    });
    expect(findPicked("Ekatarina Velika", " KRUG ", covered, artists).song).toMatchObject({
      title: "Krug",
      artist: "Ekatarina Velika",
    });
    expect(findPicked(null, "Zemlja", covered, artists).focus).toMatchObject({
      kind: "song",
      song: { title: "Zemlja" },
    });
  });

  it("ranks a tie alike, after only those played more", () => {
    const haustor = artist(3, "Haustor", "haustor", 3);
    const tied = [...songs, song("Moja prva ljubav", haustor, 3)];
    const ranked = (name: string) =>
      findPicked(name, null, tied, [...artists, haustor]).focus?.standing;
    expect(ranked("Haustor")).toEqual({ rank: 2, of: 3, share: 3 / 11 });
    expect(ranked("Ekatarina Velika")).toEqual({ rank: 2, of: 3, share: 3 / 11 });
    expect(ranked("Azra")).toEqual({ rank: 1, of: 3, share: 5 / 11 });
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

describe("songsByArtist", () => {
  it("gives each credited artist their songs, most played first", () => {
    const credit = (id: number) => ({ id, name: `Artist ${id}`, nameKey: "", slug: "" });
    const byArtist = songsByArtist([
      songStat("x", { plays: 1, artists: [credit(1)] }),
      songStat("y", { plays: 3, artists: [credit(1), credit(2)] }),
      songStat("z", { plays: 2, artists: [credit(2)] }),
    ]);
    expect(byArtist.get(1)?.map(({ title }) => title)).toEqual(["y", "x"]);
    expect(byArtist.get(2)?.map(({ title }) => title)).toEqual(["y", "z"]);
  });
});
