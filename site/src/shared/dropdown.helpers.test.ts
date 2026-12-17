import { describe, expect, it } from "vitest";
import { panelShift } from "@/shared/dropdown.helpers";

describe("panelShift", () => {
  it("leaves a panel alone when it fits", () => {
    expect(panelShift({ left: 100, width: 300 }, 0, 1000)).toBe(0);
    expect(panelShift({ left: 8, width: 984 }, 0, 1000)).toBe(0);
  });

  it("moves a panel back from the right edge, keeping room at the edge", () => {
    expect(panelShift({ left: 800, width: 300 }, 0, 1000)).toBe(-108);
  });

  it("never pushes a panel past the left edge to fit it on the right", () => {
    expect(panelShift({ left: 20, width: 1000 }, 0, 1000)).toBe(-12);
  });

  it("moves a panel in from the left edge", () => {
    expect(panelShift({ left: -50, width: 300 }, 0, 1000)).toBe(58);
  });

  it("works from where the panel would sit unmoved", () => {
    expect(panelShift({ left: 692, width: 300 }, -108, 1000)).toBe(-108);
    expect(panelShift({ left: 400, width: 300 }, -108, 1000)).toBe(0);
  });
});
