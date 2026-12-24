import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { airDate } from "@/i18n/format";
import { type Focus, findPicked } from "@/stats/focus";
import {
  focusFieldView,
  focusHighlightsView,
  focusRecordings,
} from "@/stats/focus-section.helpers";
import { parseStatsQuery } from "@/stats/stats-query";
import { artistStat, songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "highlights" });
const tf = createTranslator({ locale: "en", messages, namespace: "highlights.focus" });
const tg = createTranslator({ locale: "en", messages, namespace: "highlights.figure" });
const tu = createTranslator({ locale: "en", messages, namespace: "units" });

const azra = artistStat("Azra", { id: 1, nameKey: "azra", plays: 5, songs: 2 });
const queen = artistStat("Queen", { id: 2, nameKey: "queen", plays: 1 });
const credit = (artist: typeof azra) => ({
  id: artist.id,
  name: artist.name,
  slug: artist.slug,
  nameKey: artist.nameKey,
});
const balkan = songStat("Balkan", {
  recording: "r1",
  artist: "Azra",
  artists: [credit(azra)],
  plays: 3,
  episodes: 2,
  firstAired: "2026-01-01",
  lastAired: "2026-03-01",
  firstReleased: "1982-01-01",
});
const lose = songStat("Lose", {
  recording: "r2",
  artist: "Azra",
  artists: [credit(azra)],
  plays: 2,
  firstAired: "2026-02-01",
  lastAired: "2026-02-01",
  firstReleased: "1984-01-01",
});
const bohemian = songStat("Bohemian", {
  recording: "r3",
  artist: "Queen",
  artists: [credit(queen)],
});
const songs = [balkan, lose, bohemian];
const artists = [azra, queen];

const artistFocus: Focus = {
  kind: "artist",
  artist: azra,
  songs: [balkan, lose],
  standing: { rank: 1, of: 2, share: 5 / 6 },
};
const songFocus: Focus = {
  kind: "song",
  song: balkan,
  standing: { rank: 1, of: 3, share: 0.5 },
};

describe("focusFieldView", () => {
  const field = (
    address: Record<string, string>,
    offered = artists,
    tab: "played" | "highlights" = "highlights",
  ) => {
    const query = parseStatsQuery({ show: "sample-show", ...address });
    return focusFieldView(
      query,
      tab,
      findPicked(query.artist, query.song, songs, offered),
      songs,
      offered,
      tf,
    );
  };

  it("offers every artist and song, most played first, with nothing picked", () => {
    const view = field({}, [queen, azra]);
    expect(view).toMatchObject({ artist: null, artists: ["Azra", "Queen"] });
    expect(view.songs.map((option) => option.label)).toEqual([
      "Balkan – Azra",
      "Lose – Azra",
      "Bohemian – Queen",
    ]);
    expect(view).toMatchObject({ songArtists: [], missing: [] });
  });

  it("keeps the song field to the picked artist's songs, and names the song's artists", () => {
    const view = field({ artist: "azra", song: "Balkan – Azra" });
    expect(view).toMatchObject({
      artist: "Azra",
      song: "Balkan – Azra",
      songArtists: ["Azra"],
    });
    expect(view.songs).toEqual([
      { label: "Balkan – Azra", artist: "Azra" },
      { label: "Lose – Azra", artist: "Azra" },
    ]);
    expect(view.href).not.toMatch(/[?&](artist|song)=/);
    expect(view.href).toMatch(/^\/stats\?show=sample-show(&|$)/);
    expect(field({ artist: "azra" }, artists, "played").href).toBe(
      "/stats/played?show=sample-show",
    );
  });

  it("says in its fields how many names a search leaves", () => {
    expect(field({}).text).toMatchObject({
      artistPlaceholder: "Any artist",
      songPlaceholder: "Any song",
    });
    expect(field({ q: "love" }).text).toMatchObject({
      artistPlaceholder: "2 artists match “love”",
      songPlaceholder: "3 songs match “love”",
    });
    expect(field({ q: "love" }, [azra]).text.artistPlaceholder).toBe("1 artist matches “love”");
  });

  it("says which asked-for names didn't air", () => {
    const view = field({ artist: "Nobody", song: "Nothing" });
    expect(view.missing.map((missing) => missing.name)).toEqual(["Nobody", "Nothing"]);
    expect(view.missing[0]?.note).toBe(tf("notFound", { name: "Nobody" }));
  });
});

describe("focusRecordings", () => {
  it("counts an artist's songs, and a song's own recording beside it", () => {
    expect(focusRecordings(artistFocus)).toEqual({ counted: ["r1", "r2"], song: null });
    expect(focusRecordings(songFocus)).toEqual({ counted: ["r1"], song: "r1" });
  });
});

describe("focusHighlightsView", () => {
  const view = (focus: Focus, loaded: Partial<Parameters<typeof focusHighlightsView>[0]> = {}) =>
    focusHighlightsView({
      focus,
      songs,
      years: [],
      alongside: [],
      around: null,
      inRange: [],
      links: [],
      ends: [],
      t,
      tf,
      tg,
      tu,
      ...loaded,
    });

  it("heads an artist with a link to their page, and a song with the song", () => {
    expect(view(artistFocus)).toMatchObject({
      artistLink: { href: "/artists/Azra", name: "Azra" },
      song: null,
    });
    expect(view(songFocus)).toMatchObject({ artistLink: null, song: balkan });
  });

  it("draws a bar for every year from the first to the last, empty ones included", () => {
    const bars = view(songFocus, {
      years: [
        { year: 2024, count: 2 },
        { year: 2026, count: 1 },
      ],
    }).yearBars;
    expect(bars?.map((bar) => [bar.key, bar.value])).toEqual([
      ["2024", 2],
      ["2025", 0],
      ["2026", 1],
    ]);
    expect(bars?.[0]?.title).toBe(tf("yearPlays", { year: "2024", count: 2 }));
    expect(bars?.[0]?.opens).toEqual({
      title: t("panel.year", { year: "2024" }),
      subject: { panel: "year", year: 2024 },
    });
    expect(view(songFocus).yearBars).toBeNull();
  });

  it("opens the episodes a neighbour aired in turn with a song, the earlier one first", () => {
    const song = view(songFocus);
    expect(song.beforeOpens?.(lose).subject).toEqual({ panel: "turn", rec: "r2", with: "r1" });
    expect(song.afterOpens?.(lose).subject).toEqual({ panel: "turn", rec: "r1", with: "r2" });
    expect(view(artistFocus).beforeOpens).toBeUndefined();
  });

  it("sums up the plays, standing, release years (when known) and air dates", () => {
    const figures = view(artistFocus).figures;
    expect(figures.map((figure) => figure.label)).toEqual([
      tg("plays"),
      tg("rank"),
      tg("share"),
      tg("songs"),
      tg("released"),
      tg("firstAired"),
      tg("lastAired"),
    ]);
    const artist = (label: string) => figures.find((figure) => figure.label === label);
    expect(artist(tg("plays"))?.value).toBe(tg("number", { value: 5 }));
    expect(artist(tg("songs"))?.value).toBe(tg("number", { value: 2 }));
    expect(artist(tg("rank"))?.note).toBe(tg("ofArtists", { count: 2 }));
    expect(artist(tg("released"))?.value).toBe(tg("yearSpan", { first: "1982", last: "1984" }));
    expect(artist(tg("firstAired"))?.value).toBe(airDate("2026-01-01"));
    expect(artist(tg("lastAired"))?.value).toBe(airDate("2026-03-01"));
    const songFigures = view(songFocus).figures;
    const song = (label: string) => songFigures.find((figure) => figure.label === label);
    expect(song(tg("rank"))?.note).toBe(tg("ofSongs", { count: 3 }));
    expect(song(tg("episodes"))?.value).toBe(tg("number", { value: 2 }));
    expect(song(tg("released"))?.value).toBe("1982");
    const unreleased: Focus = { kind: "song", song: bohemian, standing: songFocus.standing };
    expect(view(unreleased).figures.map((figure) => figure.label)).not.toContain(tg("released"));
  });

  it("lists an artist's songs and decades, but not a song's", () => {
    const artist = view(artistFocus);
    expect(artist.artistSongs).toEqual([{ song: balkan }, { song: lose }]);
    expect(artist.decades?.map((decade) => decade.start)).toEqual([1980]);
    expect(artist.songPlays({ song: balkan })).toBe(tu("plays", { count: 3 }));
    expect(artist.songOpens(balkan).subject).toEqual({ panel: "song", rec: "r1" });
    expect(view(songFocus)).toMatchObject({ artistSongs: null, decades: null, lasting: null });
  });

  it("lists the songs aired before, after and alongside, keeping only the counted songs", () => {
    const loaded = view(songFocus, {
      around: {
        before: [
          { recording: "r2", count: 2 },
          { recording: "gone", count: 1 },
        ],
        after: [],
      },
      alongside: [{ recording: "r3", count: 4 }],
    });
    expect(loaded.before).toEqual([{ song: lose, count: 2 }]);
    expect(loaded.after).toBeNull();
    expect(loaded.alongside).toEqual([{ song: bohemian, count: 4 }]);
    expect(loaded.times({ count: 2 })).toBe(tf("times", { count: 2 }));
    expect(loaded.inEpisodes({ count: 4 })).toBe(t("inEpisodes", { count: 4 }));
    expect(loaded.alongsideOpens(bohemian)).toEqual({
      title: t("panel.episodesAlongside", { name: "Balkan" }),
      subject: { panel: "alongside", rec: "r3" },
    });
    expect(view(songFocus).before).toBeNull();
  });

  it("lists an artist's streaks, openers and closers among their songs, but not a song's", () => {
    const inRange = ["2026-03-01", "2026-02-01", "2026-01-01"].map((airDate, index) => ({
      id: 3 - index,
      title: airDate,
      airDate,
      imageUrl: null,
      durationS: 7200,
      url: "",
      analysed: true,
      incomplete: false,
    }));
    const links = [1, 2, 3].flatMap((episode) => [
      { recording: "r1", episode, plays: 1 },
      { recording: "r3", episode, plays: 1 },
    ]);
    const ends = [
      { recording: "r1", opened: 0, closed: 2 },
      { recording: "r3", opened: 3, closed: 0 },
    ];
    const loaded = { inRange, links, ends };
    const artist = view(artistFocus, loaded);
    expect(artist.streaks).toEqual([
      { song: balkan, episodes: 3, first: "2026-01-01", last: "2026-03-01" },
    ]);
    expect(artist.openers).toBeNull();
    expect(artist.closers).toEqual([{ song: balkan, count: 2 }]);
    expect(artist.episodeCount({ song: balkan, count: 2 })).toBe(tu("episodes", { count: 2 }));
    expect(view(songFocus, loaded)).toMatchObject({ streaks: null, openers: null, closers: null });
  });
});
