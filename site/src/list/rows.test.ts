import { describe, expect, it } from "vitest";
import { airingRow, artistRow, episodeRow, showRow, songRow } from "@/list/rows";
import { episodeSummary, showSummary } from "@/testing/radio-rows";
import { songSummary } from "@/testing/song-rows";
import { english as t } from "@/testing/translate";

const song = songSummary("Texas Sun", {
  trackId: 7,
  slug: "khruangbin-leon-bridges-texas-sun",
  artist: "Khruangbin & Leon Bridges",
  coverUrl: "https://is1-ssl.mzstatic.com/kb.jpg",
  artists: [
    { id: 1, name: "Khruangbin", nameKey: "khruangbin", slug: "khruangbin" },
    { id: 2, name: "Leon Bridges", nameKey: "leon bridges", slug: "leon-bridges-2" },
  ],
});

const episode = episodeSummary({
  id: 12,
  title: "Glazbeni kurikulum #41",
  airDate: "2026-01-09",
  url: "https://www.mixcloud.com/sample/41/",
});

describe("songRow", () => {
  it("links each credited artist and counts plays", () => {
    const row = songRow({ ...song, plays: 2, lastAired: "2026-01-09" }, t, { show: 3 });
    expect(row).toMatchObject({
      href: "/songs/khruangbin-leon-bridges-texas-sun",
      artists: [
        { href: "/artists/khruangbin", name: "Khruangbin" },
        { href: "/artists/leon-bridges-2", name: "Leon Bridges" },
      ],
      detail: "last Jan 9, 2026",
      count: "2 plays",
      image: song.coverUrl,
      node: { kind: "song", id: 7, scope: { series: 3 } },
    });
  });

  it("falls back to the credit text, and without plays takes a time and key for a count", () => {
    expect(songRow({ ...song, artists: [] }, t)).toMatchObject({
      artists: undefined,
      detail: "Khruangbin & Leon Bridges",
    });
    const row = songRow(song, t, { at: "appears at ~12:00", key: "720-7" });
    expect(row).toMatchObject({ at: "appears at ~12:00", key: "720-7", count: undefined });
  });

  it("names its album and year first when another recording has the same title", () => {
    const twin = { ...song, edition: "Živa Pička, 2009", lastAired: "2026-01-09" };
    expect(songRow(twin, t).detail).toBe("Živa Pička, 2009 · last Jan 9, 2026");
  });

  it("dates its latest live play only when it is later than its last airing", () => {
    const aired = { ...song, lastAired: "2026-01-09" };
    expect(songRow({ ...aired, lastPlayed: "2026-03-01" }, t).detail).toBe(
      "last Jan 9, 2026 · played live Mar 1, 2026",
    );
    expect(songRow({ ...aired, lastPlayed: "2025-03-01" }, t).detail).toBe("last Jan 9, 2026");
  });
});

describe("artistRow", () => {
  it("counts songs and plays and dates the last airing", () => {
    const row = artistRow(
      {
        id: 2,
        name: "Leon Bridges",
        nameKey: "leon bridges",
        slug: "leon-bridges",
        plays: 4,
        songs: 2,
        lastAired: "2026-01-09",
        imageUrl: "https://upload.wikimedia.org/leon.jpg",
        imageLogo: false,
      },
      t,
    );
    expect(row).toMatchObject({
      href: "/artists/leon-bridges",
      detail: "2 songs · last Jan 9, 2026",
      count: "4 plays",
      node: { kind: "artist", id: 2 },
      image: "https://upload.wikimedia.org/leon.jpg",
      portrait: true,
    });
  });
});

describe("airingRow", () => {
  it("says where the song plays and counts plays only past one", () => {
    expect(airingRow({ ...episode, plays: 1, firstS: 2400 }, t)).toMatchObject({
      at: "appears at ≈\u00a040:00",
      count: undefined,
    });
    expect(airingRow({ ...episode, plays: 2, firstS: 60 }, t).count).toBe("2 plays");
  });
});

describe("episodeRow", () => {
  it("is titled by its date, links its show and offers to listen at a web address only", () => {
    const row = episodeRow({ ...episode, showSlug: "sample-show", showName: "Sample Show" }, t);
    expect(row).toMatchObject({
      href: "/episodes/12-2026-01-09",
      title: "Jan 9, 2026",
      detailLink: { href: "/shows/sample-show", text: "Sample Show" },
      detail: "Glazbeni kurikulum #41",
      listen: {
        href: episode.url,
        text: "Listen",
        label: "Listen to Jan 9, 2026 on Mixcloud",
      },
      node: { kind: "episode", id: 12 },
    });
    expect(row.badge).toBeUndefined();
    expect(episodeRow({ ...episode, url: "javascript:alert(1)" }, t).listen).toBeUndefined();
  });

  it("shows every episode's own title, and leaves out the show in a list kept to it", () => {
    const inShow = { ...episode, showSlug: "sample-show", showName: "Sample Show" };
    const title = "Sample Show - 09012026";
    expect(episodeRow({ ...inShow, title }, t).detail).toBe(title);
    expect(episodeRow(inShow, t, { show: 3 }).detailLink).toBeUndefined();
  });

  it("marks a guest mix, opens only analysed episodes and badges the others", () => {
    expect(episodeRow({ ...episode, showSlug: null, showName: null }, t).detail).toBe(
      "Not part of a show · Glazbeni kurikulum #41",
    );
    const pending = episodeRow({ ...episode, analysed: false }, t);
    expect(pending.node).toBeUndefined();
    expect(pending.badge).toEqual({ text: "Not analysed yet", variant: "outline" });
    expect(episodeRow({ ...episode, incomplete: true }, t).badge).toEqual({
      text: "Incomplete",
      variant: "secondary",
    });
  });

  it("names an episode by its id, and by show and date or else its title", () => {
    expect(episodeRow(episode, t, { showName: "Sample Show" }).favorite).toEqual({
      kind: "episode",
      ref: 12,
      name: "Sample Show, Jan 9, 2026",
    });
    expect(episodeRow(episode, t).favorite?.name).toBe("Glazbeni kurikulum #41");
  });
});

describe("showRow", () => {
  it("links the show with its progress and last airing, and stars it by its address", () => {
    const show = {
      ...showSummary({ id: 3, slug: "sample-show", name: "Sample Show", listed: 4, analysed: 3 }),
      lastAired: "2026-02-13",
    };
    expect(showRow(show, t)).toEqual({
      key: "show-3",
      href: "/shows/sample-show",
      title: "Sample Show",
      image: null,
      detail: "3 of 4 episodes analysed · last Feb 13, 2026",
      favorite: { kind: "show", ref: "sample-show", name: "Sample Show" },
    });
  });
});
