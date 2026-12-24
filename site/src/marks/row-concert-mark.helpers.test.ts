import { describe, expect, it } from "vitest";
import { markError, rowConcertMarkView } from "@/marks/row-concert-mark.helpers";

describe("rowConcertMarkView", () => {
  it("shows nothing until the visitor is known to be signed in", () => {
    expect(rowConcertMarkView("hidden", "signed-out", "x").shown).toBe(false);
  });

  it("is pressed only when marked, and waits while the marks load", () => {
    const states = (
      [
        ["checking", "loading"],
        ["marked", "loaded"],
        ["unmarked", "loaded"],
      ] as const
    ).map(([state, phase]) => {
      const view = rowConcertMarkView(state, phase, "x");
      return [view.shown, view.pressed, view.busy];
    });
    expect(states).toEqual([
      [true, false, true],
      [true, true, false],
      [true, false, false],
    ]);
  });

  it("shows nothing when the marks failed to come, rather than every concert unmarked", () => {
    expect(rowConcertMarkView("unmarked", "failed", "x").shown).toBe(false);
  });
});

describe("markError", () => {
  it("says nothing once saved, that the visitor was signed out, or that it failed", () => {
    expect(
      (["saved", "signed-out", "failed", "refused"] as const).map((outcome) => markError(outcome)),
    ).toEqual([null, "signedOut", "failed", "failed"]);
  });
});
