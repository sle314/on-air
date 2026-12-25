import { describe, expect, it } from "vitest";
import { songNameView } from "@/stats/highlight-lists.helpers";
import { songStat } from "@/testing/stats-rows";

describe("songNameView", () => {
  it("links the song and each credited artist, else shows the credit as aired", () => {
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
    const uncredited = songNameView(songStat("Krug", { artist: "Azra feat. Someone" }));
    expect(uncredited.credits).toBeNull();
    expect(uncredited.artist).toBe("Azra feat. Someone");
  });
});
