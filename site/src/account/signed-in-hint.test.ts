import { describe, expect, it } from "vitest";
import { hasSignedInHint, SIGNED_IN_HINT } from "@/account/signed-in-hint";

describe("hasSignedInHint", () => {
  it("finds the hint among the page's cookies, and only by its whole name", () => {
    expect(hasSignedInHint("")).toBe(false);
    expect(hasSignedInHint(`theme=dark; ${SIGNED_IN_HINT}=1`)).toBe(true);
    expect(hasSignedInHint(`x${SIGNED_IN_HINT}=1`)).toBe(false);
  });
});
