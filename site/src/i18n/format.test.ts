import { describe, expect, it } from "vitest";
import {
  airDate,
  allOfList,
  anyOfList,
  approximateTime,
  clock,
  countryName,
  duration,
  number,
} from "@/i18n/format";

describe("format", () => {
  it("gives exact and approximate positions, rounding and never negative", () => {
    expect([clock(540), clock(3750)]).toEqual(["9:00", "1:02:30"]);
    expect([725, 4320, 59.6, -3, Number.NaN].map(approximateTime)).toEqual([
      "≈ 12:05",
      "≈ 1:12:00",
      "≈ 1:00",
      "≈ 0:00",
      "≈ 0:00",
    ]);
  });

  it("gives lengths in minutes, hours or both, never negative or missing", () => {
    expect([45 * 60, 2 * 3600, 7080, -90, Number.NaN].map(duration)).toEqual([
      "45 min",
      "2 hr",
      "1 hr 58 min",
      "0 min",
      "0 min",
    ]);
  });

  it("formats the calendar day whatever the time zone", () => {
    expect(airDate("2026-12-11")).toBe("Dec 11, 2026");
    expect(airDate("2027-01-01")).toBe("Jan 1, 2027");
    expect(airDate("2026-12-11T05:00:00Z")).toBe("Dec 11, 2026");
    expect(airDate("unknown")).toBe("unknown");
  });

  it("groups thousands and joins names with or and and", () => {
    expect(number(12345)).toBe("12,345");
    expect(anyOfList(["Serbia", "Yugoslavia"])).toBe("Serbia or Yugoslavia");
    expect(allOfList(["United Kingdom", "United States"])).toBe("United Kingdom and United States");
  });

  it("names countries, leaving former states to the caller since Intl calls YU Serbia", () => {
    const former = (code: string) => `former ${code}`;
    expect(["RS", "GB", "YU", "XC", "1x"].map((code) => countryName(code, former))).toEqual([
      "Serbia",
      "United Kingdom",
      "former YU",
      "former XC",
      "1x",
    ]);
  });
});
