import { describe, expect, it, vi } from "vitest";
import { nextAddress, shownChoice, toggleBox } from "@/live/address.helpers";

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

describe("shownChoice", () => {
  const address = (query: string) => new URLSearchParams(query);
  const band = { param: "band", picked: "1" };

  it("shows the server's choice for the loaded address, the visitor's pick while it loads, else the address", () => {
    expect(shownChoice(band, address("band=abc"), address("band=abc"))).toBe("1");
    expect(shownChoice(band, address(""), address(""))).toBe("1");
    expect(shownChoice(band, address("band=2"), address("band=abc"))).toBe("2");
    expect(shownChoice(band, address(""), address("band=2"))).toBe("");
    expect(shownChoice({ param: "city" }, address("city=3"), address("city=3"))).toBe("3");
    expect(shownChoice({ param: "city" }, address(""), address(""))).toBe("");
  });
});

describe("toggleBox", () => {
  const toggle = { param: "setlist", value: "known", label: "Known only", offered: true };

  it("ticks the box while the address has the filter, flipping it through the shared query", () => {
    const go = vi.fn();
    const off = toggleBox(toggle, new URLSearchParams(""), go);
    expect(off).toMatchObject({ id: "toggle-setlist", label: "Known only", checked: false });
    off?.flip();
    expect(go).toHaveBeenCalledWith("setlist", "known");
    const on = toggleBox(toggle, new URLSearchParams("setlist=known"), go);
    expect(on?.checked).toBe(true);
    on?.flip();
    expect(go).toHaveBeenLastCalledWith("setlist", null);
  });

  it("offers a filter that wouldn't narrow anything only once it is on, to undo it", () => {
    const idle = { ...toggle, offered: false };
    expect(toggleBox(idle, new URLSearchParams(""), vi.fn())).toBeNull();
    expect(toggleBox(idle, new URLSearchParams("setlist=known"), vi.fn())?.checked).toBe(true);
  });
});
