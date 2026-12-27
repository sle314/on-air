import { describe, expect, it } from "vitest";
import type { ArtistSummary } from "@/db/sql";
import type { SongMatch } from "@/search/queries";
import { NO_MATCHES, searchRequest, searchView } from "@/search/search-page.helpers";
import type { SearchResults } from "@/search/search-results";
import { liveSeries } from "@/testing/live-rows";
import { songSummary } from "@/testing/song-rows";
import { t, tc } from "@/testing/translate";

const song: SongMatch = { ...songSummary("Balkan"), plays: 3 };

const artist: ArtistSummary = {
  id: 1,
  name: "Azra",
  nameKey: "azra",
  slug: "azra",
  plays: 3,
  songs: 1,
  imageUrl: null,
  imageLogo: false,
};

const performance = {
  bandName: "The Band",
  artistSlug: "the-band",
  songSlug: "balkan",
  title: "Balkan",
  plays: 2,
  concerts: 2,
  lastDate: "2025-04-12",
  imageUrl: null,
  imageLogo: false,
};
const band = liveSeries({
  concerts: 2,
  known: 2,
  songs: 1,
  firstDate: "2024-01-01",
  lastDate: "2025-04-12",
});
const noRadio = { songs: NO_MATCHES, artists: NO_MATCHES, countries: [] };
const noLive = { songs: [], bands: [] };

const found = (
  raw: Record<string, string>,
  results: Partial<Extract<SearchResults, { kind: "found" }>>,
) =>
  searchView({
    request: searchRequest({ q: "azra", ...raw }),
    results: { kind: "found", bandsLoaded: true, live: null, radio: null, ...results },
    t,
    tc,
  });

const headings = (view: ReturnType<typeof found>) =>
  view.groups.map((group) => [group.title, group.lists.map((list) => list.heading)]);

describe("searchRequest", () => {
  it("trims and cuts the query, searches from two letters and reads the country filter", () => {
    expect(searchRequest({ q: "  Az " })).toMatchObject({ query: "Az", searchable: true });
    expect(searchRequest({ q: "a" }).searchable).toBe(false);
    expect(searchRequest({}).query).toBe("");
    const request = searchRequest({ q: "a".repeat(150), country: "RS" });
    expect(request.query).toHaveLength(100);
    expect(request.filter.countries).toEqual(["RS"]);
  });

  it("searches everything unless concerts or the radio are asked for", () => {
    expect(searchRequest({ q: "balkan" }).source).toBe("all");
    expect(searchRequest({ q: "balkan", in: "live" }).source).toBe("live");
    expect(searchRequest({ q: "balkan", in: "radio" }).source).toBe("radio");
    expect(searchRequest({ q: "balkan", in: "tv" }).source).toBe("all");
  });
});

describe("searchView", () => {
  it("titles the page after the query, or says it is too short to search", () => {
    expect(found({}, { radio: noRadio }).title).toBe('search.results {"query":"azra"}');
    const short = searchView({
      request: searchRequest({ q: "a" }),
      results: { kind: "none", bandsLoaded: true },
      t,
      tc,
    });
    expect(short.emptyNote).toBe("search.tooShort");
  });

  it("puts concerts before the radio, artists before songs, titling each only when both show", () => {
    const both = found(
      {},
      {
        live: { songs: [performance], bands: [band] },
        radio: {
          ...noRadio,
          songs: { rows: [song], total: 1 },
          artists: { rows: [artist], total: 5 },
        },
      },
    );
    expect(headings(both)).toEqual([
      ["search.live", ["liveIndex.bands", "search.liveSongs"]],
      ["search.radio", ["search.artists", "search.songs"]],
    ]);
    const [live, radio] = both.groups;
    // A song found in concerts opens under the band that played it.
    expect(live?.lists[1]?.rows[0]).toMatchObject({
      href: "/songs/balkan?band=the-band",
      title: "Balkan",
    });
    expect(radio?.lists[0]?.shown).toBe('search.shown {"count":1,"total":5}');
    const onlyLive = found({ in: "live" }, { live: { songs: [performance], bands: [] } });
    expect(headings(onlyLive)).toEqual([[null, ["search.liveSongs"]]]);
  });

  it("offers the sources only when bands are loaded, keeping the query", () => {
    const view = found({ in: "radio" }, { radio: noRadio });
    expect(view.sources?.choices.find((choice) => choice.current)?.key).toBe("radio");
    expect(view.sources?.choices.map((choice) => choice.href)).toEqual([
      "/search?q=azra",
      "/search?q=azra&in=live",
      "/search?q=azra&in=radio",
    ]);
    const none = found({ in: "live" }, { bandsLoaded: false, radio: noRadio });
    expect(none.sources).toBeNull();
  });

  it("offers the country filter when the radio was searched, keeping the source", () => {
    expect(found({}, { live: noLive }).countryFilter).toBeNull();
    expect(
      found({ in: "radio" }, { radio: { ...noRadio, countries: ["RS"] } }).countryFilter,
    ).toEqual({
      keep: { q: "azra", in: "radio" },
      offered: [{ code: "RS", name: "Serbia" }],
    });
  });

  it("says nothing matched, or nothing from the picked countries", () => {
    expect(found({}, { live: noLive, radio: noRadio }).emptyNote).toBe("search.none");
    expect(found({ country: "HR" }, { radio: noRadio }).emptyNote).toBe("nothing");
    expect(found({}, { live: { songs: [performance], bands: [] } }).emptyNote).toBeNull();
  });
});
