import { describe, expect, it } from "vitest";
import { choicesView, letterBarView, paginationView } from "@/list/table-controls.helpers";

const t = (key: string, values?: Record<string, string | number>) =>
  values ? `${key} ${JSON.stringify(values)}` : key;

describe("choicesView", () => {
  it("marks the current choice", () => {
    const { choices } = choicesView("b", [
      { value: "a", text: "A", href: "/a" },
      { value: "b", text: "B", href: "/b" },
    ]);
    expect(choices.map((choice) => choice.current)).toEqual([false, true]);
  });
});

describe("letterBarView", () => {
  it("links only the letters that have rows, naming the # bucket", () => {
    const view = letterBarView("#", ["a", "#"], (letter) => `/l/${letter}`, t);
    expect(view.all).toEqual({ href: "/l/null", current: false, text: "all" });
    expect(view.letters).toHaveLength(27);
    expect(view.letters[0]).toEqual({
      letter: "a",
      linked: true,
      href: "/l/a",
      current: false,
      text: "A",
      label: undefined,
    });
    expect(view.letters[1]).toEqual({ letter: "b", linked: false, text: "B" });
    expect(view.letters[26]).toMatchObject({ linked: true, current: true, label: "other" });
  });

  it("marks all as current without a letter", () => {
    expect(letterBarView(null, [], String, t).all.current).toBe(true);
  });
});

describe("paginationView", () => {
  const hrefFor = (page: number) => `/p/${page}`;

  it("hides a single page", () => {
    expect(paginationView(1, 1, hrefFor, t).hidden).toBe(true);
    expect(paginationView(1, 2, hrefFor, t).hidden).toBe(false);
  });

  it("steps only where there is a page to go to", () => {
    expect(paginationView(1, 3, hrefFor, t).previous).toEqual({ href: null, text: "previous" });
    expect(paginationView(1, 3, hrefFor, t).next).toEqual({ href: "/p/2", text: "next" });
    expect(paginationView(3, 3, hrefFor, t).next.href).toBeNull();
  });

  it("keys each gap by its place and marks the current page", () => {
    const { numbers } = paginationView(5, 10, hrefFor, t);
    expect(numbers.map((number) => number.key)).toEqual([
      "1",
      "gap-1",
      "4",
      "5",
      "6",
      "gap-5",
      "10",
    ]);
    expect(numbers[3]).toEqual({
      gap: false,
      key: "5",
      href: "/p/5",
      current: true,
      text: "5",
      label: 'page {"page":5}',
    });
  });
});
