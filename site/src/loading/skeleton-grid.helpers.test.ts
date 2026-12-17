import { describe, expect, it } from "vitest";
import { skeletonGridView } from "@/loading/skeleton-grid.helpers";

describe("skeletonGridView", () => {
  it("gives one distinct key per block", () => {
    expect(skeletonGridView(2, 3).cells).toEqual([0, 1, 2, 3, 4, 5]);
    expect(skeletonGridView(1, 1).cells).toEqual([0]);
    expect(skeletonGridView(0, 4).cells).toEqual([]);
  });

  it("caps the narrow-screen columns at two", () => {
    expect(skeletonGridView(1, 4).columns).toEqual({ "--cols": 4, "--cols-narrow": 2 });
    expect(skeletonGridView(1, 1).columns).toEqual({ "--cols": 1, "--cols-narrow": 1 });
  });
});
