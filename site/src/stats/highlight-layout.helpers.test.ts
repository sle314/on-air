import { describe, expect, it } from "vitest";
import { glanceView } from "@/stats/highlight-layout.helpers";

describe("glanceView", () => {
  it("puts one chart beside the figures", () => {
    expect(glanceView("decades")).toEqual({ sharesRow: true, aside: "decades", below: null });
    expect(glanceView([null, "decades"])).toEqual({
      sharesRow: true,
      aside: "decades",
      below: null,
    });
  });

  it("puts two charts in a row of their own", () => {
    expect(glanceView(["years", "decades"])).toEqual({
      sharesRow: false,
      aside: null,
      below: ["years", "decades"],
    });
  });

  it("leaves the figures the whole row without a chart", () => {
    expect(glanceView([])).toEqual({ sharesRow: false, aside: null, below: null });
    expect(glanceView(false)).toEqual({ sharesRow: false, aside: null, below: null });
  });
});
