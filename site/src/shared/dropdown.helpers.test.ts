import { describe, expect, it } from "vitest";
import { panelShift } from "@/shared/dropdown.helpers";

describe("panelShift", () => {
  it("moves a panel that doesn't fit in from either edge, keeping room at the edge", () => {
    const cases = [
      // Fits as it is.
      [{ left: 100, width: 300 }, 0, 0],
      [{ left: 8, width: 984 }, 0, 0],
      [{ left: 800, width: 300 }, 0, -108],
      // Never pushed past the left edge to fit it on the right.
      [{ left: 20, width: 1000 }, 0, -12],
      [{ left: -50, width: 300 }, 0, 58],
      // Already shifted: worked out from where it would sit unmoved.
      [{ left: 692, width: 300 }, -108, -108],
      [{ left: 400, width: 300 }, -108, 0],
    ] as const;
    expect(cases.map(([rect, shift]) => [rect, shift, panelShift(rect, shift, 1000)])).toEqual(
      cases,
    );
  });
});
