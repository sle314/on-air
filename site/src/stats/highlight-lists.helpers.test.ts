import { describe, expect, it } from "vitest";
import { rankedView, songEntriesView, songNameView } from "@/stats/highlight-lists.helpers";
import { songStat } from "@/testing/stats-rows";

describe("rankedView", () => {
  it("scrolls only past ten entries", () => {
    expect(rankedView(Array.from({ length: 10 })).scrolls).toBe(false);
    expect(rankedView(Array.from({ length: 11 })).scrolls).toBe(true);
  });
});

describe("songEntriesView", () => {
  const krug = songStat("Krug", { recording: "r1", plays: 3 });

  it("keys each song by recording, with its value and what it opens", () => {
    const [entry] = songEntriesView(
      [{ song: krug, count: 2 }],
      ({ count }) => `${count} times`,
      (song) => ({ title: song.title, subject: { panel: "song", rec: song.recording } }),
    );
    expect(entry).toEqual({
      key: "r1",
      song: krug,
      value: "2 times",
      opens: { title: "Krug", subject: { panel: "song", rec: "r1" } },
    });
  });

  it("opens nothing when not asked to", () => {
    expect(songEntriesView([{ song: krug }], () => "")[0]?.opens).toBeUndefined();
  });
});

describe("songNameView", () => {
  it("links the song and each credited artist, a comma before all but the first", () => {
    const view = songNameView(
      songStat("Krug", {
        slug: "krug",
        artists: [
          { id: 1, name: "Azra", slug: "azra", nameKey: "azra" },
          { id: 2, name: "Šarlo", slug: "sarlo", nameKey: "sarlo" },
        ],
      }),
    );
    expect(view.href).toBe("/songs/krug");
    expect(view.credits).toEqual([
      { id: 1, href: "/artists/azra", name: "Azra", afterAnother: false },
      { id: 2, href: "/artists/sarlo", name: "Šarlo", afterAnother: true },
    ]);
  });

  it("links a single credited artist with no comma", () => {
    const view = songNameView(
      songStat("Krug", { artists: [{ id: 1, name: "Azra", slug: "azra", nameKey: "azra" }] }),
    );
    expect(view.credits).toEqual([
      { id: 1, href: "/artists/azra", name: "Azra", afterAnother: false },
    ]);
  });

  it("shows the credit as aired when no artist is known", () => {
    const view = songNameView(songStat("Krug", { artist: "Azra feat. Someone" }));
    expect(view.credits).toBeNull();
    expect(view.artist).toBe("Azra feat. Someone");
  });
});
