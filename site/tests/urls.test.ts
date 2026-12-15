import { describe, expect, it } from "vitest";
import {
  artistPath,
  hostName,
  imageUrl,
  parseRef,
  slugFromKey,
  songPath,
  webUrl,
} from "@/lib/urls";

describe("slugs", () => {
  it("come from stored keys, in any script", () => {
    expect(slugFromKey("nick cave the bad seeds")).toBe("nick-cave-the-bad-seeds");
    expect(slugFromKey("queen|somebody to love")).toBe("queen-somebody-to-love");
    expect(slugFromKey("цеца")).toBe("цеца");
  });

  it("are left out when a name folds to nothing", () => {
    expect(artistPath(42, "")).toBe("/artists/42");
    expect(songPath(7, "|me and giuliani")).toBe("/songs/7-me-and-giuliani");
  });

  it("are percent-encoded in paths", () => {
    expect(artistPath(3, "цеца")).toBe(`/artists/3-${encodeURIComponent("цеца")}`);
  });
});

describe("parseRef", () => {
  it("reads the id and slug, decoding non-ASCII slugs", () => {
    expect(parseRef("12-red-right-hand")).toEqual({ id: 12, slug: "red-right-hand" });
    expect(parseRef(encodeURIComponent("3-цеца"))).toEqual({ id: 3, slug: "цеца" });
    expect(parseRef("42")).toEqual({ id: 42, slug: "" });
    expect(parseRef("5-100%-pure")).toEqual({ id: 5, slug: "100%-pure" });
  });

  it("refuses anything that isn't a sensible id", () => {
    for (const bad of [
      "",
      "0-x",
      "-1",
      "abc",
      "12345678901234567890-x",
      "%E0%A4%A",
      "1.5",
      "07-x",
    ]) {
      expect(parseRef(bad)).toBeNull();
    }
  });
});

describe("imageUrl", () => {
  it("loads artwork only over https", () => {
    const cover = "https://is1-ssl.mzstatic.com/image/thumb/x/400x400cc.jpg";
    expect(imageUrl(cover)).toBe(cover);
    for (const bad of ["http://example.com/a.jpg", "javascript:alert(1)", "not a url", null]) {
      expect(imageUrl(bad)).toBeNull();
    }
  });
});

describe("webUrl", () => {
  it("keeps web addresses and drops anything else", () => {
    expect(webUrl("https://www.mixcloud.com/sample/x/")).toBe("https://www.mixcloud.com/sample/x/");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "not a url"]) {
      expect(webUrl(bad)).toBeUndefined();
    }
  });
});

describe("hostName", () => {
  it("names Mixcloud only on its own domain", () => {
    expect(hostName("https://www.mixcloud.com/x/")).toBe("Mixcloud");
    expect(hostName("https://m.mixcloud.com/x/")).toBe("Mixcloud");
    expect(hostName("https://mixcloud.com.evil.example/")).toBe("mixcloud.com.evil.example");
    expect(hostName("https://evil.example/?mixcloud.com")).toBe("evil.example");
    expect(hostName("https://notmixcloud.com/")).toBe("notmixcloud.com");
  });
});
