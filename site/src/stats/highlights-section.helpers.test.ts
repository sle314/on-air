import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { highlightsView } from "@/stats/highlights-section.helpers";
import { percentOf } from "@/stats/percent";
import type { ArtistStat, SongPair, SongStat } from "@/stats/queries";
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

const view = (
  found: { songs?: SongStat[]; artists?: ArtistStat[]; together?: SongPair[] } = {},
  episodes = 4,
) =>
  highlightsView({
    songs: found.songs ?? [balkan, lose, bohemian],
    artists: found.artists ?? [azra, queen],
    together: found.together ?? [],
    episodes,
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
    const undated = view({ songs: [bohemian] });
    expect(undated.decades).toBeNull();
    expect(undated.typicalYear).toBeNull();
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

  it("lists the oldest songs with their release year, and the evergreens", () => {
    const shown = view();
    expect(shown.oldest).toEqual([{ song: balkan }, { song: lose }]);
    expect(shown.oldestYear({ song: lose })).toBe("1988");
    expect(shown.evergreens).toEqual([balkan]);
    expect(shown.playCount(3)).toBe(tu("plays", { count: 3 }));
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

  it("shares airings by country, a former one by its own name, genre and label", () => {
    const shown = view();
    expect(shown.countries?.map((each) => each.name)).toEqual([tc("former.YU")]);
    expect(shown.genres?.map((each) => [each.name, each.plays])).toEqual([["Rock", 5]]);
    expect(shown.labels?.map((each) => each.name)).toEqual(["Jugoton"]);
  });

  it("shows no card with nothing in it", () => {
    const empty = view({ songs: [], artists: [] });
    expect(empty.favourites).toBeNull();
    expect(empty.catalogues).toBeNull();
    expect(empty.oldest).toBeNull();
    expect(empty.evergreens).toBeNull();
    expect(empty.pairs).toBeNull();
    expect(empty.countries).toBeNull();
    expect(empty.genres).toBeNull();
    expect(empty.labels).toBeNull();
  });
});
