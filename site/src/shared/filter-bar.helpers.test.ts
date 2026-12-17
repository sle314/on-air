import { describe, expect, it } from "vitest";
import { filterQuery, typed, whole } from "@/shared/filter-bar.helpers";

describe("typed", () => {
  it("is a date or a year", () => {
    expect(typed({ type: "date", value: "" })).toBe(true);
    expect(typed({ type: "number", value: "" })).toBe(true);
    expect(typed({ type: "search", value: "" })).toBe(false);
  });
});

describe("whole", () => {
  it("takes an empty field as whole", () => {
    expect(whole({ type: "date", value: "" })).toBe(true);
    expect(whole({ type: "number", value: "" })).toBe(true);
  });

  it("waits for a date's year to be typed out", () => {
    expect(whole({ type: "date", value: "0002-05-01" })).toBe(false);
    expect(whole({ type: "date", value: "1899-12-31" })).toBe(false);
    expect(whole({ type: "date", value: "1900-01-01" })).toBe(true);
    expect(whole({ type: "date", value: "2024-03-09" })).toBe(true);
  });

  it("waits for a year's four digits", () => {
    expect(whole({ type: "number", value: "198" })).toBe(false);
    expect(whole({ type: "number", value: "1980" })).toBe(true);
  });

  it("takes any other field as whole", () => {
    expect(whole({ type: "text", value: "x" })).toBe(true);
  });
});

describe("filterQuery", () => {
  const entries: [string, string][] = [
    ["show", "the-show"],
    ["from", ""],
    ["genre", "rock"],
    ["genre", "jazz"],
    ["rfrom", "19"],
  ];
  const never = () => false;

  it("keeps filled fields in order, repeated names included", () => {
    expect(filterQuery(entries, [], never)).toBe("show=the-show&genre=rock&genre=jazz&rfrom=19");
  });

  it("leaves out dropped fields and those still being typed", () => {
    expect(filterQuery(entries, ["genre"], (name) => name === "rfrom")).toBe("show=the-show");
  });

  it("leaves out files", () => {
    expect(filterQuery([["photo", new File([], "x.png")]], [], never)).toBe("");
  });
});
