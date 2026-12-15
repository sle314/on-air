import { describe, expect, it } from "vitest";
import { searchArtists, searchSongs } from "@/db/queries/search";
import { nameKey } from "@/lib/fold";
import { skipWithoutDatabase } from "./helpers";

const songs = async (query: string) =>
  (await searchSongs(nameKey(query))).rows.map((song) => `${song.artist} / ${song.title}`);
const artists = async (query: string) =>
  (await searchArtists(nameKey(query))).rows.map((artist) => artist.name);

describe.skipIf(skipWithoutDatabase)("search", () => {
  it("finds songs however they are accented, cased or punctuated", async () => {
    expect(await songs("BALASEVIC")).toEqual(["Đorđe Balašević / Ne lomite mi bagrenje"]);
    expect(await songs("djordje")).toEqual(["Đorđe Balašević / Ne lomite mi bagrenje"]);
    expect(await songs("кукавица")).toEqual(["Цеца / Кукавица"]);
    expect(await songs("giuliani down")).toHaveLength(1);
  });

  it("matches across artist and title, most played first", async () => {
    expect(await songs("queen somebody")).toEqual([
      "Queen / Somebody To Love",
      "Queen / Somebody To Love (Live)",
    ]);
    expect(await songs("somebody to love")).toEqual([
      "Aretha Franklin / Somebody To Love",
      "Queen / Somebody To Love",
      "Queen / Somebody To Love (Live)",
    ]);
  });

  it("finds a recording under any copy's name", async () => {
    expect(await songs("remastered 2011")).toEqual(["Queen / Somebody To Love"]);
  });

  it("counts every match and gives artists their songs", async () => {
    const found = await searchSongs(nameKey("somebody to love"));
    expect(found.total).toBe(3);
    expect(found.rows[0]?.artists.map((a) => a.name)).toEqual(["Aretha Franklin"]);
    expect((await searchArtists(nameKey("queen"))).rows).toEqual([
      expect.objectContaining({ name: "Queen", plays: 3, songs: 2 }),
    ]);
    expect(await searchSongs(nameKey("nothing like this"))).toEqual({ rows: [], total: 0 });
  });

  it("finds only artists the site credits", async () => {
    expect(await artists("leon")).toEqual(["Leon Bridges"]);
    expect(await artists("khruangbin")).toEqual(["Khruangbin"]);
    expect(await artists("ЦЕЦА")).toEqual(["Цеца"]);
  });

  it("treats an underscore as a letter, not a wildcard", async () => {
    expect(await songs("_")).toEqual([]);
  });
});
