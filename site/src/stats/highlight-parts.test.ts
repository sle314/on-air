import { describe, expect, it } from "vitest";
import { percentOf } from "@/stats/highlight-parts";

describe("percentOf", () => {
  it("marks a share that would round to nothing as under the smallest shown", () => {
    expect(percentOf(0.004)).toEqual({ share: 0.004, under: "yes" });
    expect(percentOf(0.005)).toEqual({ share: 0.005, under: "no" });
    expect(percentOf(0)).toEqual({ share: 0, under: "no" });
    expect(percentOf(0.0004, 0.001)).toEqual({ share: 0.0004, under: "yes" });
    expect(percentOf(0.004, 0.001)).toEqual({ share: 0.004, under: "no" });
  });
});
