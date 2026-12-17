import { afterEach, describe, expect, it, vi } from "vitest";

const SHOWS = ["sample-show"];

async function metadataAt(siteUrl: string) {
  vi.stubEnv("SITE_URL", siteUrl);
  vi.resetModules();
  return (await import("@/stats/stats-metadata")).statsMetadata;
}

describe("statsMetadata", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lets a show's unfiltered stats be indexed, at their own address", async () => {
    const statsMetadata = await metadataAt("https://radio.example");
    const played = statsMetadata({ show: "sample-show" }, "played", "Stats", SHOWS);
    expect(played).toEqual({
      title: "Stats",
      alternates: { canonical: "/stats?show=sample-show" },
    });
    expect(statsMetadata({}, "highlights", "Highlights", SHOWS)).toEqual({
      title: "Highlights",
      alternates: { canonical: "/stats/highlights" },
    });
    expect(statsMetadata({ show: "sample-show", to: "" }, "played", "Stats", SHOWS).robots).toBe(
      undefined,
    );
  });

  it("keeps any other filter out of the index, pointing at the show's stats", async () => {
    const statsMetadata = await metadataAt("https://radio.example");
    for (const raw of [
      { show: "sample-show", from: "2026-01-01" },
      { show: "sample-show", to: "2026-01-31" },
      { show: "sample-show", e: ["4", "9"] },
      { show: "sample-show", genre: "Rock" },
      { show: "sample-show", country: "RS" },
      { show: "sample-show", artist: "Queen" },
      { show: "sample-show", songs: "2" },
    ]) {
      expect(statsMetadata(raw, "highlights", "Highlights", SHOWS)).toEqual({
        title: "Highlights",
        alternates: { canonical: "/stats/highlights?show=sample-show" },
        robots: { index: false, follow: true },
      });
    }
  });

  it("points an unknown show at the bare stats page", async () => {
    const statsMetadata = await metadataAt("https://radio.example");
    expect(statsMetadata({ show: "nothing" }, "played", "Stats", SHOWS).alternates).toEqual({
      canonical: "/stats",
    });
  });

  it("names no address until the site knows its own", async () => {
    const statsMetadata = await metadataAt("");
    expect(statsMetadata({ show: "sample-show" }, "played", "Stats", SHOWS).alternates).toBe(
      undefined,
    );
  });
});
