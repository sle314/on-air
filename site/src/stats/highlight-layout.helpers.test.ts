import { describe, expect, it } from "vitest";
import { glanceView } from "@/stats/highlight-layout.helpers";

describe("glanceView", () => {
  it("puts one chart beside the figures, two in a row of their own, none leaving them the row", () => {
    const beside = { sharesRow: true, aside: "decades", below: null };
    const alone = { sharesRow: false, aside: null, below: null };
    expect(glanceView("decades")).toEqual(beside);
    expect(glanceView([null, "decades"])).toEqual(beside);
    expect(glanceView(["years", "decades"])).toEqual({
      sharesRow: false,
      aside: null,
      below: ["years", "decades"],
    });
    expect(glanceView([])).toEqual(alone);
    expect(glanceView(false)).toEqual(alone);
  });
});
