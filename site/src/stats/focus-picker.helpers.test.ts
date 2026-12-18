import { describe, expect, it } from "vitest";
import {
  artistPick,
  type FocusChoices,
  focusHref,
  named,
  songPick,
} from "@/stats/focus-picker.helpers";

const choices = (picked: Partial<FocusChoices> = {}): FocusChoices => ({
  artist: null,
  song: null,
  artists: ["Azra", "Queen", "Bajaga"],
  songs: [
    { label: "Balkan – Azra", artist: "Azra" },
    { label: "Untitled – Nobody", artist: null },
  ],
  songArtists: [],
  ...picked,
});

describe("named", () => {
  const options = ["Azra", "azra", "Queen"];
  const same = (name: string) => name;

  it("prefers the exact name, then one that differs only in case and surrounding space", () => {
    expect(named(options, same, "azra")).toBe("azra");
    expect(named(options, same, "  QUEEN ")).toBe("Queen");
  });

  it("finds nothing for a name not offered", () => {
    expect(named(options, same, "Que")).toBeUndefined();
  });
});

describe("artistPick", () => {
  it("opens the named artist and drops a song that doesn't credit them", () => {
    expect(artistPick(choices({ song: "Balkan – Azra" }), "queen")).toEqual({
      artist: "Queen",
      song: null,
    });
  });

  it("keeps the picked song when it credits the artist", () => {
    const picked = choices({ song: "Balkan – Azra", songArtists: ["Azra"] });
    expect(artistPick(picked, "Azra")).toEqual({ artist: "Azra", song: "Balkan – Azra" });
  });

  it("opens nothing for an unknown name or the artist already picked", () => {
    expect(artistPick(choices(), "Nobody")).toBeNull();
    expect(artistPick(choices({ artist: "Azra" }), "azra")).toBeNull();
  });
});

describe("songPick", () => {
  it("opens the named song with its artist", () => {
    expect(songPick(choices({ artist: "Queen" }), "balkan – azra")).toEqual({
      artist: "Azra",
      song: "Balkan – Azra",
    });
  });

  it("keeps the picked artist for a song naming none", () => {
    expect(songPick(choices({ artist: "Queen" }), "Untitled – Nobody")).toEqual({
      artist: "Queen",
      song: "Untitled – Nobody",
    });
  });

  it("opens nothing for an unknown name or the song already picked", () => {
    expect(songPick(choices(), "Balkan")).toBeNull();
    expect(songPick(choices({ song: "Balkan – Azra" }), "Balkan – Azra")).toBeNull();
  });
});

describe("focusHref", () => {
  it("adds the pick to an address with or without a query", () => {
    expect(focusHref("/stats/highlights", { artist: "Azra" })).toBe(
      "/stats/highlights?artist=Azra",
    );
    expect(focusHref("/stats/highlights?show=a", { artist: "A & B", song: "S" })).toBe(
      "/stats/highlights?show=a&artist=A+%26+B&song=S",
    );
  });

  it("drops an empty value and keeps the other", () => {
    expect(focusHref("/stats/highlights", { artist: "", song: "S" })).toBe(
      "/stats/highlights?song=S",
    );
  });

  it("encodes non-Latin names", () => {
    expect(focusHref("/stats/highlights", { artist: "Балашевић" })).toBe(
      `/stats/highlights?artist=${encodeURIComponent("Балашевић")}`,
    );
  });

  it("leaves the address bare when nothing is picked", () => {
    expect(focusHref("/stats/highlights?show=a", { artist: null, song: "" })).toBe(
      "/stats/highlights?show=a",
    );
  });
});
