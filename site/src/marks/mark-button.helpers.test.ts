import { describe, expect, it } from "vitest";
import { markButtonView } from "@/marks/mark-button.helpers";

describe("markButtonView", () => {
  it("shows once signed in and loaded, pressed only when marked, waiting while marks load", () => {
    const views = (
      [
        ["hidden", "signed-out"],
        ["checking", "loading"],
        ["marked", "loaded"],
        ["unmarked", "loaded"],
        ["unmarked", "failed"],
      ] as const
    ).map(([state, phase]) => markButtonView(state, phase));
    expect(views.map(({ shown, pressed, busy, hint }) => [shown, pressed, busy, hint])).toEqual([
      [false, false, false, "addHint"],
      [true, false, true, "addHint"],
      [true, true, false, "removeHint"],
      [true, false, false, "addHint"],
      [false, false, false, "addHint"],
    ]);
  });
});
