import { describe, expect, it, vi } from "vitest";
import { nextAddress, shownChoice, toggleLink } from "@/live/address.helpers";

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

describe("toggleLink", () => {
  const toggle = {
    param: "setlist",
    value: "known",
    askText: "Ask",
    clearText: "Clear",
    offered: true,
  };
  const hrefOf = (param: string, value: string | null) => `/x?${param}=${value ?? ""}`;
  const click = (
    changes: Partial<{
      button: number;
      metaKey: boolean;
      ctrlKey: boolean;
      shiftKey: boolean;
      altKey: boolean;
    }> = {},
  ) => ({
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault: vi.fn(),
    ...changes,
  });

  it("follows a plain click through the shared query, turning the filter on or off", () => {
    const go = vi.fn();
    const off = toggleLink(toggle, new URLSearchParams(""), hrefOf, go);
    expect(off).toMatchObject({ href: "/x?setlist=known", text: "Ask" });
    const plain = click();
    off?.follow(plain);
    expect(plain.preventDefault).toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith("setlist", "known");
    const on = toggleLink(toggle, new URLSearchParams("setlist=known"), hrefOf, go);
    expect(on).toMatchObject({ href: "/x?setlist=", text: "Clear" });
    on?.follow(click());
    expect(go).toHaveBeenLastCalledWith("setlist", null);
  });

  it("leaves a click opening a tab or a menu to the browser", () => {
    const go = vi.fn();
    const link = toggleLink(toggle, new URLSearchParams(""), hrefOf, go);
    const openings = [
      click({ metaKey: true }),
      click({ ctrlKey: true }),
      click({ shiftKey: true }),
      click({ altKey: true }),
      click({ button: 1 }),
    ];
    for (const opening of openings) {
      link?.follow(opening);
      expect(opening.preventDefault).not.toHaveBeenCalled();
    }
    expect(go).not.toHaveBeenCalled();
  });

  it("offers a filter that wouldn't narrow anything only once it is on, to undo it", () => {
    const go = vi.fn();
    const idle = { ...toggle, offered: false };
    expect(toggleLink(idle, new URLSearchParams(""), hrefOf, go)).toBeNull();
    expect(toggleLink(idle, new URLSearchParams("setlist=known"), hrefOf, go)?.text).toBe("Clear");
  });
});
