import { describe, expect, it } from "vitest";
import { overviewHref } from "@/components/overview-list";

describe("overviewHref", () => {
  it("moves one list and keeps the others' pages", () => {
    expect(overviewHref("/shows/x", { artists: "3", songs: "2" }, "songs", 4)).toBe(
      "/shows/x?artists=3&songs=4",
    );
  });

  it("leaves the first page out of the address", () => {
    expect(overviewHref("/shows/x", { songs: "2" }, "songs", 1)).toBe("/shows/x");
  });
});
