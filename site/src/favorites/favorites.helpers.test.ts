import { describe, expect, it } from "vitest";
import {
  favoriteKey,
  favoriteStarView,
  parseFavoriteKey,
  starError,
} from "@/favorites/favorites.helpers";
import { favoriteTarget } from "@/marks/action-input";

describe("favorite keys", () => {
  it("round-trip every kind, back to what the action takes", () => {
    for (const favorite of [
      { kind: "song", ref: "queen-somebody-to-love" },
      { kind: "artist", ref: "a:b" },
      { kind: "show", ref: "sample-show" },
      { kind: "episode", ref: 12 },
      { kind: "concert", ref: 7 },
    ] as const) {
      const parsed = parseFavoriteKey(favoriteKey(favorite));
      expect(parsed).toEqual(favorite);
      expect(favoriteTarget(parsed?.kind, parsed?.ref)).toEqual(favorite);
    }
  });
});

describe("a star", () => {
  it("says why when the favorites couldn't be loaded, if told to, and tells a failed change", () => {
    expect(favoriteStarView("unmarked", "failed", null, true).error).toBe("loadFailed");
    expect(favoriteStarView("unmarked", "failed", null, false).error).toBeNull();
    expect(favoriteStarView("unmarked", "loaded", "signedOut", true).error).toBe("signedOut");
  });
});

describe("starError", () => {
  it("says nothing when saved, and tells a refusal apart from a failure or a full list", () => {
    expect(
      (["saved", "failed", "refused", "full", "signed-out"] as const).map((o) => starError(o)),
    ).toEqual([null, "failed", "refused", "full", "signedOut"]);
  });
});
