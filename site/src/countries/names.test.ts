import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { countrySummary, namedCountries } from "@/countries/names";
import messages from "../../messages/en.json";

const t = createTranslator({ locale: "en", messages, namespace: "countries" });

const codes = (countries: { code: string }[]) => countries.map((country) => country.code);

describe("namedCountries", () => {
  it("names each code once, a former state from the messages and an unknown code by itself", () => {
    expect(namedCountries(["RS", "GB", "RS"], t)).toEqual([
      { code: "RS", name: "Serbia" },
      { code: "GB", name: "United Kingdom" },
    ]);
    expect(namedCountries(["YU", "QQ"], t)).toEqual([
      { code: "QQ", name: "QQ" },
      { code: "YU", name: "Yugoslavia" },
    ]);
    expect(namedCountries([], t)).toEqual([]);
  });

  it("sorts accented names as the locale does, not by code point", () => {
    expect(codes(namedCountries(["HR", "CI"], t))).toEqual(["CI", "HR"]);
  });
});

describe("countrySummary", () => {
  it("says what the filter keeps", () => {
    expect(countrySummary({ countries: [], except: false }, t)).toBe("From any country");
    expect(countrySummary({ countries: ["YU", "RS"], except: false }, t)).toBe(
      "Only from Serbia or Yugoslavia",
    );
    expect(countrySummary({ countries: ["YU", "RS"], except: true }, t)).toBe(
      "From anywhere but Serbia and Yugoslavia",
    );
  });
});
