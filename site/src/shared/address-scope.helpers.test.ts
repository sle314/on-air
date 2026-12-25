import { describe, expect, it } from "vitest";
import { nextAddress } from "@/shared/address-scope.helpers";

describe("nextAddress", () => {
  it("sets a filter, back on the first page, keeping the others, and clears one given no value", () => {
    expect(nextAddress("tour=3&page=2&sort=oldest", "city", "7").toString()).toBe(
      "tour=3&sort=oldest&city=7",
    );
    expect(nextAddress(new URLSearchParams("city=7"), "city", "8").toString()).toBe("city=8");
    expect(nextAddress("tour=3&city=7", "city", "").toString()).toBe("tour=3");
    expect(nextAddress("tour=3&city=7", "city", null).toString()).toBe("tour=3");
  });
});
