import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { cityPickerView, pickedCity } from "@/live/cities.helpers";
import type { BandCity } from "@/live/queries";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages });
const tc = createTranslator({ locale: "en", messages, namespace: "countries" });

const city = (id: number, name: string, country: string | null, state: string | null = null) => ({
  id,
  name,
  state,
  country,
  concerts: id,
});

const cities: BandCity[] = [
  city(1, "Zagreb", "HR"),
  city(2, "Portland", "US", "Oregon"),
  city(3, "Portland", "US", "Maine"),
  city(4, "Nowhere", null),
  city(5, "Split", "HR"),
];

describe("cityPickerView", () => {
  it("names each town with its state and country and counts its concerts", () => {
    expect(cityPickerView(cities, t, tc)?.options).toEqual([
      { value: "5", text: "Split, Croatia · 5 concerts" },
      { value: "1", text: "Zagreb, Croatia · 1 concert" },
      { value: "3", text: "Portland, Maine, United States · 3 concerts" },
      { value: "2", text: "Portland, Oregon, United States · 2 concerts" },
      { value: "4", text: "Nowhere · 4 concerts" },
    ]);
    expect(cityPickerView(cities, t, tc)).toMatchObject({
      param: "city",
      label: "Town",
      allText: "Every town",
    });
  });

  it("offers no picker for a band seen in one town", () => {
    expect(cityPickerView([city(1, "Zagreb", "HR")], t, tc)).toBeNull();
    expect(cityPickerView([], t, tc)).toBeNull();
  });
});

describe("pickedCity", () => {
  it("takes only one of the band's towns, by its plain id", () => {
    expect(pickedCity({ city: "3" }, cities)).toBe(3);
    for (const value of ["9", "3abc", "-3", "3.0", " 3", "", "0x3"]) {
      expect(pickedCity({ city: value }, cities)).toBeUndefined();
    }
    expect(pickedCity({}, cities)).toBeUndefined();
  });
});
