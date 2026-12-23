import { describe, expect, it } from "vitest";
import {
  artistPath,
  concertPath,
  concertRef,
  hostName,
  imageUrl,
  parseRef,
  searchPath,
  songPath,
  webUrl,
} from "@/shared/urls";

describe("concert addresses", () => {
  it("read as the concert: its id, date and city, the city folded to plain words", () => {
    expect(concertRef(7, "2025-04-12", "São Paulo")).toBe("7-2025-04-12-sao-paulo");
    expect(concertRef(7, "2025-04-12", null)).toBe("7-2025-04-12");
    expect(concertPath("the-band", 7, "2025-04-12", "Novi Sad")).toBe(
      "/artists/the-band/live/7-2025-04-12-novi-sad",
    );
    expect(parseRef(concertRef(7, "2025-04-12", "Zürich"))).toEqual({
      id: 7,
      slug: "2025-04-12-zurich",
    });
  });
});

describe("paths", () => {
  it("carry the slug or query, percent-encoded", () => {
    expect(artistPath("nick-cave-the-bad-seeds")).toBe("/artists/nick-cave-the-bad-seeds");
    expect(songPath("queen-somebody-to-love-2")).toBe("/songs/queen-somebody-to-love-2");
    expect(artistPath("цеца")).toBe(`/artists/${encodeURIComponent("цеца")}`);
    expect(searchPath("queen")).toBe("/search?q=queen");
    expect(searchPath("a&b c")).toBe("/search?q=a%26b%20c");
    expect(searchPath("")).toBe("/search?q=");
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

describe("outside addresses", () => {
  it("load artwork only over https, and link only to web pages", () => {
    const cover = "https://is1-ssl.mzstatic.com/image/thumb/x/400x400cc.jpg";
    expect(imageUrl(cover)).toBe(cover);
    for (const bad of ["http://example.com/a.jpg", "javascript:alert(1)", "not a url", null]) {
      expect(imageUrl(bad)).toBeNull();
    }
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
