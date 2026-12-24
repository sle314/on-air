import { describe, expect, it } from "vitest";
import { nextAddress, shownChoice } from "@/live/address.helpers";

describe("nextAddress", () => {
  it("sets a filter, back on the first page, keeping the others", () => {
    expect(nextAddress("tour=3&page=2&sort=oldest", "city", "7").toString()).toBe(
      "tour=3&sort=oldest&city=7",
    );
    expect(nextAddress(new URLSearchParams("city=7"), "city", "8").toString()).toBe("city=8");
  });

  it("clears a filter given no value", () => {
    expect(nextAddress("tour=3&city=7", "city", "").toString()).toBe("tour=3");
    expect(nextAddress("tour=3&city=7", "city", null).toString()).toBe("tour=3");
  });
});

describe("shownChoice", () => {
  const address = (query: string) => new URLSearchParams(query);
  const band = { param: "band", picked: "1" };

  it("shows the server's choice for the address loaded, even over a value it refused", () => {
    expect(shownChoice(band, address("band=abc"), address("band=abc"))).toBe("1");
    expect(shownChoice(band, address(""), address(""))).toBe("1");
  });

  it("shows the visitor's pick while it loads", () => {
    expect(shownChoice(band, address("band=2"), address("band=abc"))).toBe("2");
    expect(shownChoice(band, address(""), address("band=2"))).toBe("");
  });

  it("shows the address's value, or nothing, without a server's choice", () => {
    expect(shownChoice({ param: "city" }, address("city=3"), address("city=3"))).toBe("3");
    expect(shownChoice({ param: "city" }, address(""), address(""))).toBe("");
  });
});
