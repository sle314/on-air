import { describe, expect, it } from "vitest";
import { photoCredit } from "@/artist/artist-photo.helpers";

describe("photoCredit", () => {
  const page = "https://commons.wikimedia.org/wiki/File:Sample.jpg";

  it("credits the author, else the site the photo is from, else plainly", () => {
    expect(photoCredit({ author: "Ana", pageUrl: page })).toEqual({
      key: "artist.photoBy",
      host: "commons.wikimedia.org",
      author: "Ana",
    });
    expect(photoCredit({ author: null, pageUrl: page })).toEqual({
      key: "artist.photoFrom",
      host: "commons.wikimedia.org",
      author: "",
    });
    for (const bad of ["not a url", "javascript:alert(1)", ""]) {
      expect(photoCredit({ author: null, pageUrl: bad })).toEqual({
        key: "artist.photo",
        host: "",
        author: "",
      });
      expect(photoCredit({ author: "Ana", pageUrl: bad }).key).toBe("artist.photoBy");
      expect(photoCredit({ author: "Ana", pageUrl: bad, logo: true }).key).toBe("artist.logoBy");
    }
  });
});
