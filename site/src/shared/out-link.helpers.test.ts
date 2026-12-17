import { describe, expect, it } from "vitest";
import { outLinkView } from "@/shared/out-link.helpers";

describe("outLinkView", () => {
  it("links to an http(s) address", () => {
    expect(outLinkView("https://example.org/a").safeHref).toBe("https://example.org/a");
    expect(outLinkView("http://example.org").safeHref).toBe("http://example.org");
  });

  it("links nowhere without a safe address", () => {
    expect(outLinkView(null).safeHref).toBeUndefined();
    expect(outLinkView("").safeHref).toBeUndefined();
    expect(outLinkView("javascript:alert(1)").safeHref).toBeUndefined();
    expect(outLinkView("not a url").safeHref).toBeUndefined();
  });
});
