import { describe, expect, it } from "vitest";
import { choiceRows, offersSearch } from "@/shared/choice-list.helpers";

const options = [
  { value: "rock", label: "Rock" },
  { value: "pop", label: "Pop Rock" },
  { value: "jazz", label: "Jazz" },
];

describe("offersSearch", () => {
  it("offers a search box only for a long list, and only when it has a name", () => {
    expect(offersSearch("Find", 21)).toBe(true);
    expect(offersSearch("Find", 20)).toBe(false);
    expect(offersSearch(undefined, 50)).toBe(false);
  });
});

describe("choiceRows", () => {
  it("marks the picked choices, keying each checkbox by its tick", () => {
    const rows = choiceRows(options, ["jazz"], "");
    expect(rows.map((row) => [row.value, row.ticked, row.checkboxKey])).toEqual([
      ["rock", false, "false"],
      ["pop", false, "false"],
      ["jazz", true, "true"],
    ]);
  });

  it("hides choices whose name lacks the typed text, ignoring case and spaces, ticked ones too", () => {
    const hidden = (text: string) => choiceRows(options, [], text).map((row) => row.hidden);
    expect(hidden("")).toEqual([false, false, false]);
    expect(hidden("   ")).toEqual([false, false, false]);
    expect(hidden(" ROCK ")).toEqual([false, false, true]);
    expect(hidden("polka")).toEqual([true, true, true]);
    const [rock] = choiceRows(options, ["rock"], "jazz");
    expect(rock).toMatchObject({ value: "rock", ticked: true, hidden: true });
  });
});
