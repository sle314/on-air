import { describe, expect, it } from "vitest";
import {
  artistPick,
  type FocusChoices,
  focusHref,
  named,
  songPick,
  suggestions,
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
  it("prefers the exact name, then one that differs only in case and surrounding space", () => {
    const options = ["Azra", "azra", "Queen"];
    const same = (name: string) => name;
    expect(named(options, same, "azra")).toBe("azra");
    expect(named(options, same, "  QUEEN ")).toBe("Queen");
    expect(named(options, same, "Que")).toBeUndefined();
  });
});

describe("artistPick", () => {
  it("opens the named artist, keeping the picked song only when it credits them", () => {
    expect(artistPick(choices({ song: "Balkan – Azra" }), "queen")).toEqual({
      artist: "Queen",
      song: null,
    });
    const picked = choices({ song: "Balkan – Azra", songArtists: ["Azra"] });
    expect(artistPick(picked, "Azra")).toEqual({ artist: "Azra", song: "Balkan – Azra" });
  });

  it("opens nothing for an unknown name or the artist already picked", () => {
    expect(artistPick(choices(), "Nobody")).toBeNull();
    expect(artistPick(choices({ artist: "Azra" }), "azra")).toBeNull();
  });
});

describe("songPick", () => {
  it("opens the named song with its artist, keeping the picked one for a song naming none", () => {
    expect(songPick(choices({ artist: "Queen" }), "balkan – azra")).toEqual({
      artist: "Azra",
      song: "Balkan – Azra",
    });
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
  it("adds the set parts of a pick, encoded, to an address with or without a query", () => {
    const page = "/stats/highlights";
    expect([
      focusHref(page, { artist: "Azra" }),
      focusHref(`${page}?show=a`, { artist: "A & B", song: "S" }),
      focusHref(page, { artist: "", song: "S" }),
      focusHref(page, { artist: "Балашевић" }),
      focusHref(`${page}?show=a`, { artist: null, song: "" }),
    ]).toEqual([
      `${page}?artist=Azra`,
      `${page}?show=a&artist=A+%26+B&song=S`,
      `${page}?song=S`,
      `${page}?artist=${encodeURIComponent("Балашевић")}`,
      `${page}?show=a`,
    ]);
  });
});

describe("suggestions", () => {
  const names = ["Azra", "Električni Orgazam", "Haustor", "Idoli", "Šarlo Akrobata"];

  it("offers the names holding what is typed, ignoring case and accents", () => {
    expect(suggestions(names, "  ORG")).toEqual(["Električni Orgazam"]);
    expect(suggestions(names, "sarlo")).toEqual(["Šarlo Akrobata"]);
    expect(suggestions(names, "Šarlo")).toEqual(["Šarlo Akrobata"]);
    expect(suggestions(names, "zz")).toEqual([]);
  });

  it("offers no more than its limit, in the list's order, its first ones while nothing is typed", () => {
    expect(suggestions(names, "", 2)).toEqual(["Azra", "Električni Orgazam"]);
    expect(suggestions(names, "a", 3)).toEqual(["Azra", "Električni Orgazam", "Haustor"]);
  });
});
