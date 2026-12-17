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
    const counted = await searchSongs(nameKey("somebody to love"), {
      countries: ["GB"],
      except: false,
    });
    expect(counted.total).toBe(2);
  });

  it("offers the countries the matches come from", async () => {
    expect((await searchCountries(nameKey("balasevic"))).sort()).toEqual(["RS", "YU"]);
    expect((await searchCountries(nameKey("somebody to love"))).sort()).toEqual(["GB"]);
  });

  it("treats an underscore as a letter, not a wildcard", async () => {
    expect(await songs("_")).toEqual([]);
  });
});
