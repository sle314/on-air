import { describe, expect, it } from "vitest";
import { favoriteTarget, isEventId } from "@/marks/action-input";

describe("favoriteTarget", () => {
  it("takes a slug for a song, artist or show and an event id for an episode", () => {
    expect(favoriteTarget("song", "queen-somebody-to-love")).toEqual({
      kind: "song",
      ref: "queen-somebody-to-love",
    });
    expect(favoriteTarget("episode", 12)).toEqual({ kind: "episode", ref: 12 });
  });

  it("refuses what no page of the site sends", () => {
    const refused: [unknown, unknown][] = [
      ["constructor", "x"],
      ["toString", "x"],
      ["song", 12],
      ["song", ""],
      ["artist", "x".repeat(201)],
      ["episode", "12"],
      ["episode", 1.5],
      ["episode", -1],
      [undefined, "x"],
    ];
    for (const [kind, ref] of refused) expect(favoriteTarget(kind, ref)).toBeNull();
  });
});

describe("isEventId", () => {
  it("takes a positive whole number only", () => {
    expect(isEventId(7)).toBe(true);
    for (const value of [0, -7, 7.5, "7", Number.NaN, 2 ** 53])
      expect(isEventId(value)).toBe(false);
  });
});
