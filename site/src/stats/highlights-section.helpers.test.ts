import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { highlightsView } from "@/stats/highlights-section.helpers";
import { percentOf } from "@/stats/percent";
import type {
  ArtistStat,
  EpisodeLink,
  ScopeEpisode,
  SongEnds,
  SongPair,
  SongStat,
  SongTurn,
} from "@/stats/queries";
import { artistStat, songStat } from "@/testing/stats-rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "highlights" });
const tf = createTranslator({ locale: "en", messages, namespace: "highlights.figure" });
const tu = createTranslator({ locale: "en", messages, namespace: "units" });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

const azra = artistStat("Azra", { id: 1, slug: "azra", plays: 5, songs: 2 });
const queen = artistStat("Queen", { id: 2, slug: "queen", plays: 1, songs: 1 });
const credit = { id: 1, name: "Azra", slug: "azra", nameKey: "azra" };
const balkan = songStat("Balkan", {
  recording: "r1",
  artists: [credit],
  plays: 3,
  firstAired: "2026-01-01",
  lastAired: "2026-03-01",
  firstReleased: "1982-01-01",
  countries: ["YU"],
  genre: "Rock",
  label: "Jugoton",
});
const lose = songStat("Lose", {
  recording: "r2",
  artists: [credit],
  plays: 2,
  firstReleased: "1988-01-01",
  countries: ["YU"],
  genre: "Rock",
});
const bohemian = songStat("Bohemian", { recording: "r3" });

const episode = (id: number, airDate: string): ScopeEpisode => ({
  id,
  title: airDate,
  airDate,
  imageUrl: null,
  durationS: 7200,
  url: "",
  analysed: true,
  incomplete: false,
});
const inRange = [episode(2, "2026-03-01"), episode(1, "2025-12-01")];

const view = (
  found: {
    songs?: SongStat[];
    artists?: ArtistStat[];
    together?: SongPair[];
    inTurn?: SongTurn[];
    links?: EpisodeLink[];
    ends?: SongEnds[];
  } = {},
  episodes = 4,
) =>
  highlightsView({
    songs: found.songs ?? [balkan, lose, bohemian],
    artistSongs: found.songs ?? [balkan, lose, bohemian],
    artists: found.artists ?? [azra, queen],
    together: found.together ?? [],
    inTurn: found.inTurn ?? [],
    firstEver: new Map(),
    episodes,
    inRange,
    links: found.links ?? [],
    ends: found.ends ?? [],
    t,
    tf,
    tu,
    tc,
  });

describe("highlightsView", () => {
  it("sums up the counted songs at a glance", () => {
    const figures = view().figures;
    const figure = (label: string) => figures.find((each) => each.label === label);
    expect(figure(tf("airings"))?.value).toBe(tf("number", { value: 6 }));
    expect(figure(tf("perEpisode"))?.value).toBe(tf("decimal", { value: 1.5 }));
    expect(figure(tf("songsOnce"))).toEqual({
      label: tf("songsOnce"),
      value: t("share", percentOf(1 / 3)),
      note: tu("songs", { count: 1 }),
    });
    expect(figure(tf("artistsOnce"))?.note).toBe(t("artistCount", { count: 1 }));
    expect(figure(tf("countries"))?.value).toBe(tf("number", { value: 1 }));
    expect(figure(tf("released"))?.value).toBe(tf("yearSpan", { first: "1982", last: "1988" }));
  });

  it("leaves out the figures that would divide by nothing or have nothing to say", () => {
    const labels = view({ songs: [], artists: [] }, 0).figures.map((figure) => figure.label);
    expect(labels).toEqual([tf("episodes"), tf("airings"), tf("songs"), tf("artists")]);
  });

  it("gives the decades and the typical year, when any song has a release year", () => {
    const dated = view();
    expect(dated.decades?.map((decade) => decade.start)).toEqual([1980]);
    expect(dated.typicalYear).toBe(t("typicalYear", { year: "1982" }));
    expect(view({ songs: [bohemian] })).toMatchObject({ decades: null, typicalYear: null });
  });

  it("links favourite and deep-catalogue artists, each opening their songs", () => {
    const shown = view();
    const opens = {
      title: t("panel.songsBy", { name: "Azra" }),
      subject: { panel: "artist", id: 1 },
    };
    expect(shown.favourites).toEqual([
      {
        id: 1,
        href: "/artists/azra",
        name: "Azra",
        value: t("playsOfSongs", { plays: 5, songs: 2 }),
        opens,
      },
    ]);
    expect(shown.catalogues).toEqual([
      { id: 1, href: "/artists/azra", name: "Azra", value: tu("songs", { count: 2 }), opens },
    ]);
  });

  it("lists the oldest songs and evergreens, and shares airings by country, genre and label", () => {
    const shown = view();
    expect(shown.oldest).toEqual([{ song: balkan }, { song: lose }]);
    expect(shown.oldestYear({ song: lose })).toBe("1988");
    expect(shown.evergreens).toEqual([balkan]);
    expect(shown.playCount(3)).toBe(tu("plays", { count: 3 }));
    expect(shown.countries?.map((each) => each.name)).toEqual([tc("former.YU")]);
    expect(shown.genres?.map((each) => [each.name, each.plays])).toEqual([["Rock", 5]]);
    expect(shown.labels?.map((each) => each.name)).toEqual(["Jugoton"]);
  });

  it("opens each listed song's episodes, and each share's songs by the value songs hold", () => {
    const shown = view();
    expect(shown.songOpens(balkan)).toEqual({
      title: t("panel.episodesWith", { name: balkan.title }),
      subject: { panel: "song", rec: balkan.recording },
    });
    expect(shown.openerOpens(balkan).subject).toEqual({
      panel: "end",
      rec: balkan.recording,
      side: "opened",
    });
    expect(shown.closerOpens(balkan).subject).toMatchObject({ side: "closed" });
    const yugoslavia = shown.countries?.[0];
    expect(yugoslavia && shown.shareOpens("country")(yugoslavia)).toEqual({
      title: t("panel.share", { of: "country", name: tc("former.YU") }),
      subject: { panel: "share", of: "country", name: "YU" },
    });
  });

  it("pairs songs aired together, each pair opening the episodes with both", () => {
    const together = [
      { first: "r1", second: "r2", episodes: 2 },
      { first: "r1", second: "gone", episodes: 5 },
    ];
    expect(view({ together }).pairs).toEqual([
      {
        key: "r1 r2",
        first: balkan,
        second: lose,
        value: t("inEpisodes", { count: 2 }),
        opens: {
          title: t("panel.episodesWithBoth"),
          subject: { panel: "pair", rec: "r1", with: "r2" },
        },
      },
    ]);
  });

  it("pairs songs aired back to back, opening the episodes they did, in that order", () => {
    const inTurn = [{ first: "r2", second: "r1", episodes: 3 }];
    expect(view({ inTurn }).inTurn).toEqual([
      {
        key: "r2 r1",
        first: lose,
        second: balkan,
        value: tu("episodes", { count: 3 }),
        opens: {
          title: t("panel.inTurn", { first: lose.title, second: balkan.title }),
          subject: { panel: "turn", rec: "r2", with: "r1" },
        },
      },
    ]);
  });

  it("lists artists missing the longest and those with the most songs heard once", () => {
    const gone = artistStat("Gone", { id: 3, slug: "gone", plays: 4, lastAired: "2025-06-01" });
    const once = (title: string) => songStat(title, { recording: title, artists: [credit] });
    const latest = { ...azra, lastAired: "2026-03-01" };
    const songs = [once("a"), once("b"), balkan];
    const aired = (id: number): EpisodeLink => ({ recording: "a", episode: id, plays: 1 });
    const shown = view({ artists: [latest, gone], songs, links: [aired(1), aired(2)] });
    expect(shown.missing?.map((artist) => [artist.name, artist.value])).toEqual([
      ["Gone", t("lastHeard", { date: "Jun 1, 2025" })],
    ]);
    // With only the earlier episode picked, its day is the latest counted.
    const earlier = { ...azra, lastAired: "2025-12-01" };
    const picked = view({ artists: [earlier, gone], songs, links: [aired(1)] });
    expect(picked.missing?.map((artist) => artist.name)).toEqual(["Gone"]);
    expect(shown.heardOnce?.map((artist) => [artist.name, artist.value])).toEqual([
      ["Azra", tu("songs", { count: 2 })],
    ]);
  });

  it("links the widest episodes and names the month seasonal songs air in", () => {
    const links = [
      { recording: "r1", episode: 1, plays: 1 },
      { recording: "r2", episode: 1, plays: 1 },
      { recording: "r1", episode: 2, plays: 1 },
    ];
    const shown = view({ links, songs: [balkan, { ...lose, countries: ["HR", "YU"] }] });
    expect(shown.widestYears).toEqual([
      {
        key: 1,
        href: "/episodes/1-2025-12-01",
        title: "2025-12-01",
        day: "Dec 1, 2025",
        value: t("yearRange", { first: "1982", last: "1988" }),
        opens: {
          title: t("panel.spread", { of: "years" }),
          subject: { panel: "spread", id: 1, of: "years" },
        },
      },
    ]);
    expect(shown.widestCountries).toBeNull();
    expect(shown.seasonal).toBeNull();
    expect(shown.seasonMonth({ song: balkan, month: 12 })).toBe("December");
  });

  it("lists openers, closers and streaks, and charts newcomers and ages over two or more points", () => {
    const links = [
      { recording: "r1", episode: 1, plays: 1 },
      { recording: "r1", episode: 2, plays: 2 },
      { recording: "r2", episode: 2, plays: 1 },
    ];
    const ends = [{ recording: "r1", opened: 2, closed: 0 }];
    const shown = view({
      links,
      ends,
      songs: [balkan, lose, { ...bohemian, firstAired: "2026-02-01" }],
    });
    expect(shown.openers).toEqual([{ song: balkan, count: 2 }]);
    expect(shown.closers).toBeNull();
    expect(shown.episodeCount({ song: balkan, count: 2 })).toBe(tu("episodes", { count: 2 }));
    expect(shown.streaks).toEqual([
      { song: balkan, episodes: 2, first: "2025-12-01", last: "2026-03-01" },
    ]);
    expect(shown.newcomers).toEqual([
      { month: "2026-01", songs: 2 },
      { month: "2026-02", songs: 1 },
    ]);
    expect(shown.ages).toEqual([
      { year: 2025, age: 43 },
      { year: 2026, age: 44 },
    ]);
    expect(shown.overTime).toBe(true);
    const one = view({ links: links.slice(0, 1) });
    expect(one).toMatchObject({ newcomers: null, ages: null, overTime: false, streaks: null });
  });

  it("shows no card with nothing in it", () => {
    expect(view({ songs: [], artists: [] })).toMatchObject({
      favourites: null,
      catalogues: null,
      oldest: null,
      evergreens: null,
      pairs: null,
      inTurn: null,
      missing: null,
      heardOnce: null,
      widestYears: null,
      widestCountries: null,
      seasonal: null,
      openers: null,
      closers: null,
      streaks: null,
      newcomers: null,
      ages: null,
      countries: null,
      genres: null,
      labels: null,
    });
  });
});
