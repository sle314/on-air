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
    ] as const) {
      const parsed = parseFavoriteKey(favoriteKey(favorite));
      expect(parsed).toEqual(favorite);
      expect(favoriteTarget(parsed?.kind, parsed?.ref)).toEqual(favorite);
    }
  });

  it("names nothing for a key no page makes", () => {
    for (const key of ["episode:abc", "episode:1.5", "episode:", "song:", "band:x", "song"]) {
      expect(parseFavoriteKey(key)).toBeNull();
    }
  });
});

describe("a star", () => {
  it("shows once the favorites came, pressed for a favorite, disabled while they load", () => {
    expect(favoriteStarView("marked", "loaded", null, true)).toEqual({
      shown: true,
      pressed: true,
      busy: false,
      error: null,
    });
    expect(favoriteStarView("checking", "loading", null, true)).toMatchObject({
      shown: true,
      busy: true,
    });
    expect(favoriteStarView("hidden", "signed-out", null, true).shown).toBe(false);
  });

  it("hides and says why when the favorites couldn't be loaded, and tells a failed change", () => {
    expect(favoriteStarView("unmarked", "failed", null, true)).toMatchObject({
      shown: false,
      error: "loadFailed",
    });
    expect(favoriteStarView("unmarked", "failed", null, false).error).toBeNull();
    expect(favoriteStarView("unmarked", "loaded", "signedOut", true).error).toBe("signedOut");
  });
});

describe("starError", () => {
  it("says nothing when saved, and tells a refusal apart from a failure", () => {
    expect(
      (["saved", "failed", "refused", "signed-out"] as const).map((o) => starError(o)),
    ).toEqual([null, "failed", "refused", "signedOut"]);
  });
});
