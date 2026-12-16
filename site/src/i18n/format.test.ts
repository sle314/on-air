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

describe("clock", () => {
  it("gives an exact position", () => {
    expect(clock(540)).toBe("9:00");
    expect(clock(3750)).toBe("1:02:30");
  });
});

describe("approximateTime", () => {
  it("shows minutes and seconds under an hour", () => {
    expect(approximateTime(725)).toBe("≈\u00a012:05");
  });
  it("adds hours from an hour on", () => {
    expect(approximateTime(4320)).toBe("≈\u00a01:12:00");
  });
  it("rounds and never goes negative", () => {
    expect(approximateTime(59.6)).toBe("≈\u00a01:00");
    expect(approximateTime(-3)).toBe("≈\u00a00:00");
    expect(approximateTime(Number.NaN)).toBe("≈\u00a00:00");
  });
});

describe("duration", () => {
  it("uses minutes, hours, or both", () => {
    expect(duration(45 * 60)).toBe("45 min");
    expect(duration(2 * 3600)).toBe("2 hr");
    expect(duration(7080)).toBe("1 hr 58 min");
  });
  it("never shows a negative or missing length", () => {
    expect(duration(-90)).toBe("0 min");
    expect(duration(Number.NaN)).toBe("0 min");
  });
});

describe("airDate", () => {
  it("formats the calendar day whatever the time zone", () => {
    expect(airDate("2026-12-11")).toBe("Dec 11, 2026");
    expect(airDate("2027-01-01")).toBe("Jan 1, 2027");
    expect(airDate("2026-12-11T05:00:00Z")).toBe("Dec 11, 2026");
    expect(airDate("unknown")).toBe("unknown");
  });
});

describe("number", () => {
  it("groups thousands", () => {
    expect(number(12345)).toBe("12,345");
  });
});

describe("countryName", () => {
  const former = (code: string) => `former ${code}`;

  it("names today's countries from their code", () => {
    expect(countryName("RS", former)).toBe("Serbia");
    expect(countryName("GB", former)).toBe("United Kingdom");
  });

  it("leaves former states to the caller, since Intl calls YU Serbia", () => {
    expect(countryName("YU", former)).toBe("former YU");
    expect(countryName("XC", former)).toBe("former XC");
  });

  it("falls back to the code for anything it doesn't know", () => {
    expect(countryName("1x", former)).toBe("1x");
  });
});

describe("lists", () => {
  it("joins names with or and and", () => {
    expect(anyOfList(["Serbia", "Yugoslavia"])).toBe("Serbia or Yugoslavia");
    expect(allOfList(["United Kingdom", "United States"])).toBe("United Kingdom and United States");
  });
});
