import { describe, expect, it, vi } from "vitest";
import { fromRef, fromSlug } from "@/shared/ref";

const params = (ref: string) => Promise.resolve({ ref });

describe("fromSlug", () => {
  it("looks a slug up decoded, as a non-Latin one can arrive still percent-encoded", async () => {
    const idOf = vi.fn(async (slug: string) => (slug === "цеца" ? 9 : undefined));
    const find = vi.fn(async (id: number) => ({ id }));
    expect(await fromSlug(params("%D1%86%D0%B5%D1%86%D0%B0"), idOf, find)).toEqual({ id: 9 });
    expect(await fromSlug(params("цеца"), idOf, find)).toEqual({ id: 9 });
    expect(idOf.mock.calls).toEqual([["цеца"], ["цеца"]]);
  });

  it("looks a slug with a stray % up as it came, and finds nothing for an unknown one", async () => {
    const idOf = vi.fn(async (_slug: string) => undefined);
    const find = vi.fn(async (id: number) => ({ id }));
    expect(await fromSlug(params("100%-pure"), idOf, find)).toBeUndefined();
    expect(await fromSlug(params("%"), idOf, find)).toBeUndefined();
    expect(idOf.mock.calls).toEqual([["100%-pure"], ["%"]]);
    expect(find).not.toHaveBeenCalled();
  });
});

describe("fromRef", () => {
  it("finds the record an encoded ref names by its id", async () => {
    const find = vi.fn(async (id: number) => ({ id }));
    expect(await fromRef(params(encodeURIComponent("3-цеца")), find)).toEqual({ id: 3 });
    expect(find).toHaveBeenCalledWith(3);
  });

  it("never looks up a ref that isn't an id", async () => {
    const find = vi.fn(async (id: number) => ({ id }));
    for (const bad of ["abc", "%", "%E0%A4%A", "x-12", "0"]) {
      expect(await fromRef(params(bad), find)).toBeUndefined();
    }
    expect(find).not.toHaveBeenCalled();
  });
});
