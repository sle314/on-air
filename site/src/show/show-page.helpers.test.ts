import { describe, expect, it } from "vitest";
import type { EpisodeSummary } from "@/episode/queries";
import type { ShowSummary } from "@/show/queries";
import {
  showArtistsPageView,
  showEpisodesPageView,
  showPageView,
  showSongsPageView,
} from "@/show/show-page.helpers";
import type { SongStat } from "@/stats/queries";
import { artistStat } from "@/testing/stats-rows";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

const show: ShowSummary = {
  id: 1,
  slug: "a show",
  name: "A show",
  description: null,
  imageUrl: null,
  listed: 10,
  analysed: 7,
  incomplete: 0,
};

const song: SongStat = {
  trackId: 1,
  slug: "balkan",
  title: "Balkan",
  artist: "Azra",
  songKey: "azra balkan",
  coverUrl: null,
  edition: null,
  artists: [],
  recording: "r1",
  countries: ["HR"],
  plays: 3,
  episodes: 2,
  firstAired: "2026-01-01",
  lastAired: "2026-03-01",
  firstReleased: null,
  genre: null,
  label: null,
};

const episode: EpisodeSummary = {
  id: 5,
  title: "Episode 5",
  airDate: "2026-03-01",
  imageUrl: null,
  durationS: 3600,
  analysed: true,
  incomplete: false,
  url: "https://www.mixcloud.com/sample/episode-5/",
};

const overview = (songs: SongStat[], analysed = 7, episodes: EpisodeSummary[] = []) =>
  showPageView({ show: { ...show, analysed }, songs, artists: [], episodes, t });

describe("showPageView", () => {
  it("says why a show has no songs: not analysed yet, or none found", () => {
    expect(overview([], 0).songsEmptyNote).toBe("show.notAnalysed");
    expect(overview([]).songsEmptyNote).toBe("show.noSongs");
    expect(overview([song]).songsEmptyNote).toBeNull();
  });

  it("has episodes to list when no songs were found, without the show's name on each", () => {
    const view = overview([], 7, [episode]);
    expect(view.noEpisodes).toBe(false);
    expect(view.episodeRow(episode)).toMatchObject({ key: "episode-5", detailLink: undefined });
  });

  it("links the show's sections, names each list's pages and offers its songs' countries", () => {
    expect(overview([song])).toMatchObject({
      songsPagesLabel: 'table.pagesOf {"list":"show.topSongs"}',
      artistsPagesLabel: 'table.pagesOf {"list":"show.topArtists"}',
      episodesPagesLabel: 'table.pagesOf {"list":"show.latestEpisodes"}',
      base: "/shows/a%20show",
      allSongsHref: "/shows/a%20show/songs",
      allArtistsHref: "/shows/a%20show/artists",
      allEpisodesHref: "/shows/a%20show/episodes",
      offered: ["HR"],
      noEpisodes: true,
    });
  });
});

describe("the show's tabs", () => {
  it("address each section, with rows that open within the show", () => {
    expect(showSongsPageView(show, t).base).toBe("/shows/a%20show/songs");
    expect(showArtistsPageView(show, t).base).toBe("/shows/a%20show/artists");
    expect(showEpisodesPageView(show, t).base).toBe("/shows/a%20show/episodes");
    const everyDate = { from: null, to: null };
    expect(showSongsPageView(show, t).toRow(song, everyDate).node?.scope).toMatchObject({
      series: 1,
    });
    const artist = showArtistsPageView(show, t).toRow(artistStat("Azra"), everyDate);
    expect(artist.node?.scope).toMatchObject({ series: 1 });
    expect(showEpisodesPageView(show, t).toRow(episode).node?.scope).toMatchObject({ series: 1 });
  });

  it("open songs and artists within the dates their table was counted over", () => {
    const range = { from: "2026-01-01", to: null };
    expect(showSongsPageView(show, t).toRow(song, range).node?.scope).toEqual({
      series: 1,
      from: "2026-01-01",
      search: null,
      genres: [],
      releasedFrom: null,
      releasedTo: null,
    });
    const artist = showArtistsPageView(show, t).toRow(artistStat("Azra"), range);
    expect(artist.node?.scope).toMatchObject({ series: 1, from: "2026-01-01" });
    expect(artist.node?.scope).not.toHaveProperty("to");
  });

  it("say why a list is empty: not analysed yet, or none found", () => {
    expect(showSongsPageView({ ...show, analysed: 0 }, t).emptyText).toBe("show.notAnalysed");
    expect(showSongsPageView(show, t).emptyText).toBe("show.noSongs");
    expect(showArtistsPageView({ ...show, analysed: 0 }, t).emptyText).toBe("show.notAnalysed");
    expect(showArtistsPageView(show, t).emptyText).toBe("show.noArtists");
  });

  it("label each table's sorts and letters, and say when a show has no episodes", () => {
    expect(showSongsPageView(show, t)).toMatchObject({
      sortLabels: {
        plays: "table.sorts.plays",
        recent: "table.sorts.recent",
        title: "table.sorts.title",
        artist: "table.sorts.artist",
      },
      letterLabel: "table.byArtist",
    });
    expect(showArtistsPageView(show, t)).toMatchObject({
      sortLabels: {
        plays: "table.sorts.plays",
        recent: "table.sorts.recent",
        name: "table.sorts.name",
      },
      letterLabel: "table.byName",
    });
    expect(showEpisodesPageView(show, t)).toMatchObject({
      sortLabels: { newest: "table.sorts.newest", oldest: "table.sorts.oldest" },
      emptyText: "episodes.empty",
    });
  });
});
