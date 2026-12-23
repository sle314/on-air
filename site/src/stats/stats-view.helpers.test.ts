import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { nameKey } from "@/search/fold";
import type { ShowSummary } from "@/show/queries";
import { findPicked } from "@/stats/focus";
import type { ArtistStat, ScopeEpisode } from "@/stats/queries";
import type { StatsData } from "@/stats/stats-data";
import { parseStatsQuery } from "@/stats/stats-query";
import { playedLists, statsRequest, statsView } from "@/stats/stats-view.helpers";
import { artistStat, songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

const show: ShowSummary = {
  id: 7,
  slug: "sample-show",
  name: "Sample Show",
  description: null,
  imageUrl: null,
  listed: 3,
  analysed: 3,
  incomplete: 0,
};

const episode = (id: number): ScopeEpisode => ({
  id,
  title: `Episode ${id}`,
  airDate: "2026-01-01",
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "https://example.com",
});

const songs = [songStat("Balkan", { countries: ["YU"], genre: "Rock" })];
const artists = [artistStat("Azra", { countries: ["YU"] })];

function data(address: Record<string, string | string[]>, fields: Partial<StatsData> = {}) {
  const query = parseStatsQuery({ show: "sample-show", ...address });
  return {
    query,
    inRange: [episode(1), episode(2)],
    counted: { series: 7 },
    countedEpisodes: query.episodes?.length ?? 2,
    scopeSongs: songs,
    scopeArtists: artists,
    songs,
    artists,
    ...fields,
  };
}

describe("statsRequest", () => {
  it("finds the named show, none for an unknown one, and sends the filters to the tab's page", () => {
    expect(statsRequest({ show: "sample-show" }, [show], "played")).toMatchObject({
      show,
      action: "/stats",
    });
    expect(statsRequest({}, [show], "highlights")).toMatchObject({
      show: null,
      action: "/stats/highlights",
    });
    expect(statsRequest({ show: "gone" }, [show], "played").show).toBeNull();
  });
});

const addressKeys = (href: string | undefined) =>
  [...new Set(new URL(href ?? "/", "https://site.test").searchParams.keys())].toSorted();

describe("statsView", () => {
  const view = (address: Record<string, string | string[]>, tab: "played" | "highlights") =>
    statsView({ tab, show, data: data(address), t, tc });

  it("offers no clear links while nothing is set", () => {
    const unset = view({}, "played");
    expect(unset).toMatchObject({
      fromClear: undefined,
      toClear: undefined,
      countries: { clear: undefined },
      genres: { summary: "Any genre" },
      releasedClear: undefined,
      countedLine: "Counted from 2 analysed episodes",
    });
    expect(unset.episodes).toEqual({ clear: undefined, summary: "All 2 episodes" });
  });

  it("clears each set filter by linking to the page without it", () => {
    const allBut = (key: string) =>
      ["country", "e", "from", "genre", "rfrom", "show"].filter((kept) => kept !== key);
    const set = view(
      { from: "2026-01-01", e: "1", country: "YU", genre: ["Pop", "Rock", "Ska"], rfrom: "1980" },
      "played",
    );
    expect(addressKeys(set.fromClear?.href)).toEqual(allBut("from"));
    expect(set.fromClear?.label).toBe("Clear the start date");
    expect(set.episodes?.summary).toBe("1 picked");
    expect(addressKeys(set.episodes?.clear?.href)).toEqual(allBut("e"));
    expect(addressKeys(set.countries?.clear?.href)).toEqual(allBut("country"));
    expect(set.genres.summary).toBe("3 genres");
    expect(addressKeys(set.genres.clear.href)).toEqual(allBut("genre"));
    expect(addressKeys(set.releasedClear?.href)).toEqual(allBut("rfrom"));
    expect(set.countedLine).toBe("Counted from 1 picked episode");
  });

  it("names up to two genres and sums up a range's episodes", () => {
    const two = view({ genre: ["Pop", "Rock"], to: "2026-02-01" }, "played");
    expect(two.genres.summary).toBe("Pop or Rock");
    expect(two.episodes?.summary).toBe("All 2 in the range");
    expect(addressKeys(two.toClear?.href)).toEqual(["genre", "show"]);
  });

  it("keeps the picked artist and song in the form on either tab", () => {
    const address = { artist: "Azra", song: "Balkan – Azra" };
    for (const tab of ["highlights", "played"] as const) {
      expect(view(address, tab)).toMatchObject({ keptArtist: "Azra", keptSong: "Balkan – Azra" });
    }
  });

  it("marks the open tab, and reads the highlights only there", () => {
    const highlights = view({}, "highlights");
    expect(highlights.tabs.map((tab) => [tab.text, tab.current])).toEqual([
      ["Most played", false],
      ["Highlights", true],
    ]);
    expect(highlights.highlights?.songs).toEqual(songs);
    expect(view({}, "played").highlights).toBeNull();
  });

  it("says why nothing is listed when no episode or song counts", () => {
    const none = statsView({ tab: "highlights", show, data: data({}, { inRange: [] }), t, tc });
    expect(none).toMatchObject({
      emptyNote: "This show has no analysed episodes yet.",
      episodes: null,
      countedLine: null,
      highlights: null,
    });
    const ranged = statsView({
      tab: "played",
      show,
      data: data({ from: "2026-01-01" }, { inRange: [] }),
      t,
      tc,
    });
    expect(ranged.emptyNote).toBe("No analysed episodes aired between these dates.");
    const silent = statsView({ tab: "played", show, data: data({}, { songs: [] }), t, tc });
    expect(silent.emptyNote).toBe("No songs found in these episodes.");
  });

  it("says a pick the filters leave out has no highlights, instead of showing everyone's", () => {
    const azra = [artistStat("Azra", { countries: ["YU"], nameKey: "azra" })];
    const known = { scopeArtists: azra, artists: azra };
    const leftOut = data({ artist: "Azra", country: "GB" }, known);
    const highlights = statsView({ tab: "highlights", show, data: leftOut, t, tc });
    expect(highlights).toMatchObject({
      emptyNote: "Nothing by this pick is left under these filters.",
      highlights: null,
    });
    expect(statsView({ tab: "played", show, data: leftOut, t, tc }).emptyNote).toBeNull();
    const kept = data({ artist: "Azra" }, known);
    expect(statsView({ tab: "highlights", show, data: kept, t, tc }).emptyNote).toBeNull();
  });

  it("names each played list's pager", () => {
    expect(view({}, "played")).toMatchObject({
      songsPagesLabel: "Pages of Most played songs",
      artistsPagesLabel: "Pages of Most played artists",
    });
  });

  it("asks for pairs among the kept songs only once a song or country filter is set", () => {
    expect(view({}, "highlights").pairsAmong).toBeNull();
    expect(view({ genre: "Rock" }, "highlights").pairsAmong).toEqual(["Balkan"]);
    expect(view({ country: "GB" }, "highlights").pairsAmong).toEqual([]);
    expect(view({}, "highlights").focusAmong).toBeNull();
    expect(view({ genre: "Rock" }, "highlights").focusAmong).toEqual(["Balkan"]);
    expect(view({ country: "GB" }, "highlights").focusAmong).toBeNull();
  });

  it("offers the countries of the listed songs and artists, and none without any", () => {
    expect(view({}, "played").countries?.offered.map((country) => country.code)).toEqual(["YU"]);
    const plain = statsView({
      tab: "played",
      show,
      data: data({}, { songs: [songStat("Untitled")], artists: [artistStat("Nobody")] }),
      t,
      tc,
    });
    expect(plain.countries).toBeNull();
  });

  it("keeps what the lists' rows open to within the show and the song filters", () => {
    const played = view({ genre: ["Rock"], rfrom: "1980" }, "played");
    const song = played.songRow(songs[0] ?? songStat("x"));
    expect(song.title).toBe("Balkan");
    expect(song.node?.scope).toMatchObject({ series: 7, genres: ["Rock"], releasedFrom: 1980 });
    const artist = played.artistRow(artists[0] ?? artistStat("x"));
    expect(artist.title).toBe("Azra");
    expect(artist.node?.scope).toMatchObject({ series: 7 });
  });
});

describe("playedLists", () => {
  // Counted across the whole show, more than the songs below give them.
  const named = (name: string, id: number) =>
    artistStat(name, { id, nameKey: nameKey(name), plays: 40, songs: 9 });
  const azra = named("Azra", 1);
  const ekv = named("EKV", 2);
  const queen = named("Queen", 3);
  const credit = (artist: typeof azra) => ({
    id: artist.id,
    name: artist.name,
    slug: artist.slug,
    nameKey: artist.nameKey,
  });
  const balkan = songStat("Balkan", { artist: "Azra", artists: [credit(azra)], plays: 2 });
  const duet = songStat("Duet", {
    artist: "Azra, EKV",
    artists: [credit(azra), credit(ekv)],
    plays: 3,
  });
  const bohemian = songStat("Bohemian", { artist: "Queen", artists: [credit(queen)] });
  const songs = [balkan, duet, bohemian];
  const artists = [azra, ekv, queen];
  const lists = (artist: string | null, song: string | null) =>
    playedLists(songs, artists, findPicked(artist, song, songs, artists));

  it("lists everything while nothing is picked", () => {
    expect(lists(null, null)).toEqual({ songs, artists });
  });

  const counts = (found: ArtistStat[]) =>
    found.map(({ name, plays, songs }) => [name, plays, songs]);

  it("keeps a picked artist's songs, counting their artists from those songs alone", () => {
    const lists_ = lists("azra", null);
    expect(lists_.songs).toEqual([balkan, duet]);
    expect(counts(lists_.artists)).toEqual([
      ["Azra", 5, 2],
      ["EKV", 3, 1],
    ]);
  });

  it("finds a pick among every song, then lists only what the other filters keep", () => {
    const picked = findPicked("azra", "Duet – Azra, EKV", songs, artists);
    expect(picked.unknown).toEqual({ artist: false, song: false });
    expect(playedLists([bohemian], [queen], picked)).toEqual({ songs: [], artists: [] });
    const artistOnly = findPicked("azra", null, songs, artists);
    expect(playedLists([bohemian], [queen], artistOnly)).toEqual({ songs: [], artists: [] });
  });

  it("lists nothing when a field names something that didn't air", () => {
    for (const [artist, song] of [
      ["nobody", null],
      ["azra", "nothing"],
    ] as const) {
      expect(lists(artist, song)).toEqual({ songs: [], artists: [] });
    }
  });

  it("keeps a picked song and its artists, counted from that song", () => {
    const lists_ = lists(null, "Duet – Azra, EKV");
    expect(lists_.songs).toEqual([duet]);
    expect(counts(lists_.artists)).toEqual([
      ["Azra", 3, 1],
      ["EKV", 3, 1],
    ]);
  });
});
