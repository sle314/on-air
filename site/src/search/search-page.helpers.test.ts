import { describe, expect, it } from "vitest";
import { ANY_COUNTRY } from "@/countries/filter";
import type { ArtistSummary } from "@/db/sql";
import type { SongMatch } from "@/search/queries";
import {
  NO_MATCHES,
  searchPageView,
  searchRequest,
  searchView,
} from "@/search/search-page.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;
const tc = (key: string) => key;

const song: SongMatch = {
  trackId: 1,
  slug: "balkan",
  title: "Balkan",
  artist: "Azra",
  songKey: "azra balkan",
  coverUrl: null,
  edition: null,
  artists: [],
  plays: 3,
};

const artist: ArtistSummary = {
  id: 1,
  name: "Azra",
  nameKey: "azra",
  slug: "azra",
  plays: 3,
  songs: 1,
  imageUrl: null,
};

const view = (changes: Partial<Parameters<typeof searchPageView>[0]>) =>
  searchPageView({
    query: "azra",
    filter: ANY_COUNTRY,
    songs: NO_MATCHES,
    artists: NO_MATCHES,
    countries: [],
    t,
    tc,
    ...changes,
  });

describe("searchRequest", () => {
  it("trims and cuts the query, searches from two letters and reads the country filter", () => {
    expect(searchRequest({ q: "  Az " })).toMatchObject({ query: "Az", searchable: true });
    expect(searchRequest({ q: "a" }).searchable).toBe(false);
    expect(searchRequest({}).query).toBe("");
    const request = searchRequest({ q: "a".repeat(150), country: "RS" });
    expect(request.query).toHaveLength(100);
    expect(request.filter.countries).toEqual(["RS"]);
  });
});

describe("searchPageView", () => {
  it("titles the page after the query, or plainly before one is typed", () => {
    expect(view({}).title).toBe('search.results {"query":"azra"}');
    expect(view({ query: "" }).title).toBe("search.title");
  });

  it("offers the country filter only when there are countries to pick or picked", () => {
    expect(view({}).countryFilter).toBeNull();
    expect(view({ countries: ["RS"] }).countryFilter).toEqual({
      keep: { q: "azra" },
      offered: [{ code: "RS", name: "Serbia" }],
    });
    expect(view({ filter: { countries: ["HR"], except: false } }).countryFilter?.offered).toEqual([
      { code: "HR", name: "Croatia" },
    ]);
  });

  it("says nothing matched, or nothing from the picked countries", () => {
    expect(view({}).emptyNote).toBe("search.none");
    expect(view({ filter: { countries: ["HR"], except: false } }).emptyNote).toBe("nothing");
    expect(view({ songs: { rows: [song], total: 1 } }).emptyNote).toBeNull();
    expect(
      view({ filter: { countries: ["HR"], except: false }, artists: { rows: [artist], total: 1 } })
        .emptyNote,
    ).toBeNull();
  });

  it("lists each kind of match, noting when only the first are shown", () => {
    const found = view({
      songs: { rows: [song], total: 1 },
      artists: { rows: [artist], total: 5 },
    });
    expect(found.songs?.rows.map((row) => row.title)).toEqual(["Balkan"]);
    expect(found.songs?.shown).toBeNull();
    expect(found.artists?.shown).toBe('search.shown {"count":1,"total":5}');
    expect(view({ songs: { rows: [song], total: 1 } }).artists).toBeNull();
  });
});

describe("searching concerts", () => {
  const performance = {
    bandName: "The Band",
    artistSlug: "the-band",
    songSlug: "balkan",
    title: "Balkan",
    plays: 2,
    concerts: 2,
    lastDate: "2025-04-12",
    imageUrl: null,
  };
  const band = {
    id: 4,
    name: "The Band",
    artistSlug: "the-band",
    concerts: 2,
    known: 2,
    songs: 1,
    firstDate: "2024-01-01",
    lastDate: "2025-04-12",
    imageUrl: null,
    photo: null,
  };

  it("reads the source from the address, the radio unless concerts are asked for", () => {
    expect(searchRequest({ q: "balkan", in: "live" })).toMatchObject({
      source: "live",
      live: true,
    });
    expect(searchRequest({ q: "balkan", in: "tv" })).toMatchObject({
      source: "radio",
      live: false,
    });
  });

  it("offers the choice only when bands are loaded, keeping the query", () => {
    const request = searchRequest({ q: "balkan", in: "live" });
    const none = searchView({
      request,
      results: { kind: "radio", bandsLoaded: false, ...noRadio },
      t,
      tc,
    });
    expect(none.sources).toBeNull();
    const live = searchView({
      request,
      results: { kind: "live", bandsLoaded: true, songs: [performance], bands: [band] },
      t,
      tc,
    });
    expect(live.sources?.current).toBe("live");
    expect(live.sources?.choices.map((choice) => choice.href)).toEqual([
      "/search?q=balkan",
      "/search?q=balkan&in=live",
    ]);
    expect(live.countryFilter).toBeNull();
    expect(live.artistsHeading).toBe("liveIndex.bands");
    // A song found in concerts opens under the band that played it.
    expect(live.songs?.rows[0]).toMatchObject({
      href: "/artists/the-band/songs/balkan",
      title: "Balkan",
    });
    expect(live.artists?.rows[0]).toMatchObject({ href: "/artists/the-band", title: "The Band" });
    const nothing = searchView({
      request,
      results: { kind: "live", bandsLoaded: true, songs: [], bands: [] },
      t,
      tc,
    });
    expect(nothing.emptyNote).toBe("search.none");
  });
});

const noRadio = { songs: NO_MATCHES, artists: NO_MATCHES, countries: [] };
