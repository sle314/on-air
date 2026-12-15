import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import type { EpisodeRowInput } from "@/lib/rows";
import { artistRow, episodeRow, songRow } from "@/lib/rows";
import messages from "../messages/en.json";

const t = createTranslator({ locale: "en", messages });

const song = {
  trackId: 7,
  title: "Texas Sun",
  artist: "Khruangbin & Leon Bridges",
  songKey: "khruangbin leon bridges|texas sun",
  coverUrl: "https://is1-ssl.mzstatic.com/kb.jpg",
  artists: [
    { id: 1, name: "Khruangbin", nameKey: "khruangbin" },
    { id: 2, name: "Leon Bridges", nameKey: "leon bridges" },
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
      href: "/songs/7-khruangbin-leon-bridges-texas-sun",
      artists: [
        { href: "/artists/1-khruangbin", name: "Khruangbin" },
        { href: "/artists/2-leon-bridges", name: "Leon Bridges" },
      ],
      detail: "last Jan 9, 2026",
      count: "2 plays",
      image: song.coverUrl,
      node: { kind: "song", id: 7, show: 3 },
    });
  });

  it("falls back to the credit text when no artist is credited", () => {
    const row = songRow({ ...song, artists: [] }, t);
    expect(row.artists).toBeUndefined();
    expect(row.detail).toBe("Khruangbin & Leon Bridges");
  });

  it("shows no count without plays, and takes a time and key instead", () => {
    const row = songRow(song, t, { lead: "~12:00", key: "720-7" });
    expect(row).toMatchObject({ lead: "~12:00", key: "720-7", count: undefined });
  });
});

describe("artistRow", () => {
  it("counts songs and plays and dates the last airing", () => {
    const row = artistRow(
      {
        id: 2,
        name: "Leon Bridges",
        nameKey: "leon bridges",
        plays: 4,
        songs: 2,
        lastAired: "2026-01-09",
      },
      t,
    );
    expect(row).toMatchObject({
      href: "/artists/2-leon-bridges",
      detail: "2 songs · last Jan 9, 2026",
      count: "4 plays",
      node: { kind: "artist", id: 2 },
    });
    expect(row.image).toBeUndefined();
  });
});

describe("episodeRow", () => {
  it("is titled by its date, links its show and offers to listen", () => {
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
  });

  it("marks a guest mix", () => {
    expect(episodeRow({ ...episode, showSlug: null, showName: null }, t).detail).toBe(
      "Not part of a show · Glazbeni kurikulum #41",
    );
  });

  it("opens only analysed episodes and badges the others", () => {
    const pending = episodeRow({ ...episode, analysed: false }, t);
    expect(pending.node).toBeUndefined();
    expect(pending.badge).toEqual({ text: "Not analysed yet", variant: "outline" });
    expect(episodeRow({ ...episode, incomplete: true }, t).badge).toEqual({
      text: "Incomplete",
      variant: "secondary",
    });
  });

  it("offers no listen link for an address that isn't a web page", () => {
    expect(episodeRow({ ...episode, url: "javascript:alert(1)" }, t).listen).toBeUndefined();
  });
});
