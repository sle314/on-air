import { describe, expect, it } from "vitest";
import { markError } from "@/marks/row-concert-mark.helpers";

describe("markError", () => {
  it("says nothing once saved, that the visitor was signed out, or that it failed", () => {
    expect(
      (["saved", "signed-out", "failed", "refused"] as const).map((outcome) => markError(outcome)),
    ).toEqual([null, "signedOut", "failed", "failed"]);
  });
});
