import { describe, expect, it, vi } from "vitest";
import { shownChoice, toggleBox } from "@/live/address.helpers";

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
