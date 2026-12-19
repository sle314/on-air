import { describe, expect, it } from "vitest";
import type { CountryFilter } from "@/countries/filter";
import { nameKey } from "@/search/fold";
import { searchArtists, searchCountries, searchSongs } from "@/search/queries";
import { skipWithoutDatabase } from "@/testing/db";

const ANY: CountryFilter = { countries: [], except: false };
const songs = async (query: string, filter = ANY) =>
  (await searchSongs(nameKey(query), filter)).rows.map((song) => `${song.artist} / ${song.title}`);
const artists = async (query: string, filter = ANY) =>
  (await searchArtists(nameKey(query), filter)).rows.map((artist) => artist.name);

describe.skipIf(skipWithoutDatabase)("search", () => {
  it("finds songs however they are accented, cased or punctuated, or under any copy's name", async () => {
    expect(await songs("BALASEVIC")).toEqual(["Đorđe Balašević / Ne lomite mi bagrenje"]);
    expect(await songs("djordje")).toEqual(["Đorđe Balašević / Ne lomite mi bagrenje"]);
    expect(await songs("кукавица")).toEqual(["Цеца / Кукавица", "Цеца / Кукавица"]);
    expect(await songs("giuliani down")).toEqual(["!!! / Me and Giuliani Down by the School Yard"]);
    expect(await songs("remastered 2011")).toEqual(["Queen / Somebody To Love"]);
    // An underscore is a letter here, not a LIKE wildcard.
    expect(await songs("_")).toEqual([]);
  });

  it("names the album and year of songs only where another recording has the same title", async () => {
    const editions = async (query: string) =>
      (await searchSongs(nameKey(query), ANY)).rows.map((song) => song.edition);
    expect((await editions("кукавица")).toSorted()).toEqual(["Live, 2013", "Идентитет, 2006"]);
    expect(await editions("texas sun")).toEqual([null]);
    expect(await editions("somebody to love live")).toEqual([null]);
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

  it("counts every match, beyond the ones it shows, and gives artists their songs", async () => {
    const found = await searchSongs(nameKey("somebody to love"));
    expect(found.total).toBe(3);
    expect(found.rows[0]?.artists.map((a) => a.name)).toEqual(["Aretha Franklin"]);
    expect(await searchArtists(nameKey("queen"))).toEqual({
      rows: [
        expect.objectContaining({ name: "Queen", slug: "queen", plays: 3, songs: 2 }),
        expect.objectContaining({ name: "Queen", slug: "queen-2", plays: 1, songs: 1 }),
      ],
      total: 2,
    });
    expect(await searchSongs(nameKey("nothing like this"))).toEqual({ rows: [], total: 0 });
    const songsShown = await searchSongs(nameKey("somebody to love"), ANY, 2);
    expect(songsShown.rows.map((song) => song.artist)).toEqual(["Aretha Franklin", "Queen"]);
    expect(songsShown.total).toBe(3);
    const artistsShown = await searchArtists(nameKey("queen"), ANY, 1);
    expect(artistsShown.rows.map((artist) => artist.slug)).toEqual(["queen"]);
    expect(artistsShown.total).toBe(2);
  });

  it("finds only artists the site credits", async () => {
    expect(await artists("leon")).toEqual(["Leon Bridges"]);
    expect(await artists("khruangbin")).toEqual(["Khruangbin"]);
    expect(await artists("ЦЕЦА")).toEqual(["Цеца"]);
  });

  it("keeps matches to the chosen countries, or leaves them out", async () => {
    expect(await songs("somebody to love", { countries: ["GB"], except: false })).toEqual([
      "Queen / Somebody To Love",
      "Queen / Somebody To Love (Live)",
    ]);
    // Aretha's country isn't known, so leaving countries out keeps her.
    expect(await songs("somebody to love", { countries: ["GB"], except: true })).toEqual([
      "Aretha Franklin / Somebody To Love",
    ]);
    expect(await songs("bagrenje", { countries: ["YU"], except: false })).toHaveLength(1);
    expect(await artists("b", { countries: ["US"], except: false })).toEqual([
      "Khruangbin",
      "Leon Bridges",
    ]);
    expect(await artists("leon", { countries: ["US"], except: true })).toEqual([]);
    // A former state counts as one of an artist's countries, kept or left out.
    expect(await artists("o", { countries: ["YU"], except: false })).toEqual(["Đorđe Balašević"]);
    expect(await artists("o", { countries: ["YU"], except: true })).toEqual(["Leon Bridges"]);
    const counted = await searchSongs(nameKey("somebody to love"), {
      countries: ["GB"],
      except: false,
    });
    expect(counted.total).toBe(2);
  });

  it("offers the countries the matches come from", async () => {
    expect((await searchCountries(nameKey("balasevic"))).sort()).toEqual(["RS", "YU"]);
    expect((await searchCountries(nameKey("somebody to love"))).sort()).toEqual(["GB"]);
    expect((await searchCountries(nameKey("queen"))).sort()).toEqual(["AU", "GB"]);
  });
});
