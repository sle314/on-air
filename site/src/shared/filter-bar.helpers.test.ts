import { describe, expect, it } from "vitest";
import { filterQuery, searching, typed, whole } from "@/shared/filter-bar.helpers";

describe("typed", () => {
  it("is a date or a year", () => {
    expect(typed({ type: "date", value: "" })).toBe(true);
    expect(typed({ type: "number", value: "" })).toBe(true);
    expect(typed({ type: "search", value: "" })).toBe(false);
  });
});

describe("whole", () => {
  it("waits for a date's year or a year's four digits; anything else, empty included, is whole", () => {
    const fields = [
      ["date", "", true],
      ["number", "", true],
      ["date", "0002-05-01", false],
      ["date", "1899-12-31", false],
      ["date", "1900-01-01", true],
      ["date", "2024-03-09", true],
      ["number", "198", false],
      ["number", "1980", true],
      ["text", "x", true],
    ] as const;
    expect(fields.map(([type, value]) => [type, value, whole({ type, value })])).toEqual(fields);
  });
});

describe("filterQuery", () => {
  it("keeps filled fields in order, leaving out dropped ones, those being typed and files", () => {
    const entries: [string, string][] = [
      ["show", "the-show"],
      ["from", ""],
      ["genre", "rock"],
      ["genre", "jazz"],
      ["rfrom", "19"],
    ];
    const never = () => false;
    expect(filterQuery(entries, [], never)).toBe("show=the-show&genre=rock&genre=jazz&rfrom=19");
    expect(filterQuery(entries, ["genre"], (name) => name === "rfrom")).toBe("show=the-show");
    expect(filterQuery([["photo", new File([], "x.png")]], [], never)).toBe("");
  });
});

describe("searching", () => {
  it("is a query holding a search", () => {
    expect(searching("show=a&q=love")).toBe(true);
    expect(searching("show=a")).toBe(false);
  });
});
