import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

async function helpersAt(siteUrl: string) {
  vi.stubEnv("SITE_URL", siteUrl);
  vi.resetModules();
  return import("@/seo/preview.helpers");
}

const answer = (body: string, type: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": type } });

describe("artworkData", () => {
  let artworkData: (url: string | null) => Promise<string | null>;
  beforeEach(async () => {
    ({ artworkData } = await helpersAt("https://radio.example"));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("embeds a JPEG or PNG as a data address", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => answer("png", "image/png; charset=binary")),
    );
    expect(await artworkData("https://art.example/a.png")).toBe(
      `data:image/png;base64,${Buffer.from("png").toString("base64")}`,
    );
  });

  it("gives up on what the drawing can't read, a refusal, a failure, or no https address", async () => {
    const fetched = vi.fn(async () => answer("webp", "image/webp"));
    vi.stubGlobal("fetch", fetched);
    expect(await artworkData("https://art.example/a.webp")).toBeNull();
    fetched.mockResolvedValueOnce(answer("gone", "image/jpeg", 404));
    expect(await artworkData("https://art.example/gone.jpg")).toBeNull();
    fetched.mockRejectedValueOnce(new Error("timed out"));
    expect(await artworkData("https://art.example/slow.jpg")).toBeNull();
    expect(await artworkData("http://art.example/plain.jpg")).toBeNull();
    expect(await artworkData(null)).toBeNull();
    expect(fetched).toHaveBeenCalledTimes(3);
  });

  it("fetches nothing on a site that doesn't know its address, as in tests", async () => {
    const fetched = vi.fn(async () => answer("png", "image/png"));
    vi.stubGlobal("fetch", fetched);
    const local = await helpersAt("");
    expect(await local.artworkData("https://art.example/a.png")).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });
});

describe("previewView", () => {
  it("draws long titles smaller and leaves the artwork out when there is none", async () => {
    const { previewView } = await helpersAt("");
    const short = await previewView({ kicker: "Song", title: "Song 2", figures: [] });
    expect(short).toMatchObject({ long: false, line: null, artwork: null });
    const long = await previewView({
      kicker: "Episode",
      title: "A title well past what two lines of large type hold",
      figures: ["3 songs"],
    });
    expect(long.long).toBe(true);
  });
});
