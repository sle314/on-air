import { describe, expect, it } from "vitest";
import { showFromParams } from "@/show/from-params";
import { skipWithoutDatabase } from "@/testing/db";

const show = (slug: string) => showFromParams(Promise.resolve({ slug }));

describe.skipIf(skipWithoutDatabase)("the show a route names", () => {
  it("is found by its slug, plain or percent-encoded", async () => {
    expect((await show("sample-show"))?.slug).toBe("sample-show");
    expect((await show("sample%2Dshow"))?.slug).toBe("sample-show");
  });

  it("is missing for an unknown or malformed slug", async () => {
    expect(await show("missing")).toBeUndefined();
    expect(await show("%")).toBeUndefined();
    expect(await show("sample-show%")).toBeUndefined();
  });
});
