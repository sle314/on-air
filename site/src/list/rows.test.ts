import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import type { EpisodeRowInput } from "@/list/rows";
import { airingRow, artistRow, episodeRow, showRow, songRow, subtitle } from "@/list/rows";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });

const song = {
  trackId: 7,
  slug: "khruangbin-leon-bridges-texas-sun",
  title: "Texas Sun",
  artist: "Khruangbin & Leon Bridges",
  songKey: "khruangbin leon bridges|texas sun",
  coverUrl: "https://is1-ssl.mzstatic.com/kb.jpg",
  edition: null,
  artists: [
    { id: 1, name: "Khruangbin", nameKey: "khruangbin", slug: "khruangbin" },
    { id: 2, name: "Leon Bridges", nameKey: "leon bridges", slug: "leon-bridges-2" },
  ],
};

const episode: EpisodeRowInput = {
  id: 12,
  title: "Glazbeni kurikulum #41",
  airDate: "2026-01-09",
  imageUrl: "https://thumbnailer.mixcloud.com/41.jpg",
  durationS: 3600,
  url: "https://www.mixcloud.com/sample/41/",
  analysed: true,
  incomplete: false,
};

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

  it("doesn't repeat what the list shows already: its show's name, its date or the show", () => {
    const inShow = { ...episode, showSlug: "sample-show", showName: "Sample Show" };
    const title = "Sample Show - 09012026";
    expect(episodeRow({ ...inShow, title }, t).detail).toBeUndefined();
    expect(
      episodeRow({ ...episode, title }, t, { showName: "Sample Show" }).detail,
    ).toBeUndefined();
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

describe("subtitle", () => {
  const day = "2026-02-13";

  it("drops the show's name and a title that is only the air date", () => {
    expect(subtitle("Sample Show - 13022026", day, "Sample Show")).toBeUndefined();
    expect(subtitle("glazbeni kurikulum: 13.02.2026.", day, "Glazbeni kurikulum")).toBeUndefined();
    expect(subtitle("Sample Show 2026-02-13", day, "Sample Show")).toBeUndefined();
    expect(subtitle("Sample Show 13.2.26", day, "Sample Show")).toBeUndefined();
    expect(subtitle("Sample Show", day, "Sample Show")).toBeUndefined();
  });

  it("keeps what says more than the date", () => {
    expect(subtitle("Sample Show - Christmas special", day, "Sample Show")).toBe(
      "Christmas special",
    );
    expect(subtitle("Sample Show 41", day, "Sample Show")).toBe("41");
    expect(subtitle("Sample Show 2025", day, "Sample Show")).toBe("2025");
    expect(subtitle("Sample Show - 12.02.2026", day, "Sample Show")).toBe("12.02.2026");
    expect(subtitle("2001", day)).toBe("2001");
    // The show's name is dropped only as a whole word.
    expect(subtitle("Sample Showcase: Ana", day, "Sample Show")).toBe("Sample Showcase: Ana");
    expect(subtitle("Jazzmatazz special", day, "Jazz")).toBe("Jazzmatazz special");
    expect(subtitle("ЦЕЦА уживо", day, "Цеца")).toBe("уживо");
  });
});

describe("showRow", () => {
  it("links the show with its progress and last airing, and stars it by its address", () => {
    const show = {
      id: 3,
      slug: "sample-show",
      name: "Sample Show",
      description: null,
      imageUrl: null,
      listed: 4,
      analysed: 3,
      incomplete: 1,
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
