import { afterEach, describe, expect, it, vi } from "vitest";
import { ANY_SONG } from "@/db/scope";
import { childrenUrl, parseChildRequest } from "@/drill/child-request";

const childrenOf = vi.hoisted(() => vi.fn());
vi.mock("@/drill/children", () => ({ childrenOf }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

const { GET } = await import("@/app/api/children/[kind]/[id]/route");

const get = (kind: string, id: string, query = "") =>
  GET(new Request(`http://localhost/api/children/${kind}/${id}${query}`), {
    params: Promise.resolve({ kind, id }),
  });

describe("parseChildRequest", () => {
  const search = (text = "") => new URLSearchParams(text);

  it("reads a kind, an id and an optional scope", () => {
    expect(parseChildRequest("artist", "12", search())).toEqual({
      kind: "artist",
      id: 12,
      scope: ANY_SONG,
    });
    expect(parseChildRequest("episode", "7", search("show=3"))).toEqual({
      kind: "episode",
      id: 7,
      scope: { series: 3, ...ANY_SONG },
    });
    expect(
      parseChildRequest(
        "artist",
        "12",
        search("show=3&from=2026-01-01&e=9&e=4&q=azra&genre=Rock&rfrom=1970&junk=1"),
      ),
    ).toEqual({
      kind: "artist",
      id: 12,
      scope: {
        series: 3,
        from: "2026-01-01",
        episodes: [4, 9],
        search: "azra",
        genres: ["Rock"],
        releasedFrom: 1970,
        releasedTo: null,
      },
    });
  });

  it("writes a scope back as the address it is read from", () => {
    const scope = {
      series: 3,
      to: "2026-06-30",
      episodes: [4],
      search: "love song",
      genres: ["Rock"],
      releasedFrom: null,
      releasedTo: 1989,
    };
    const url = new URL(childrenUrl({ kind: "song", id: 1, scope }), "http://localhost");
    expect(url.pathname + url.search).toBe(
      "/api/children/song/1?show=3&to=2026-06-30&e=4&q=love+song&genre=Rock&rto=1989",
    );
    expect(parseChildRequest("song", "1", url.searchParams)?.scope).toEqual(scope);
    expect(childrenUrl({ kind: "song", id: 1 })).toBe("/api/children/song/1");
    const picked = { ...ANY_SONG, series: 3, creditedWith: 5, track: 8 };
    const pickedUrl = childrenUrl({ kind: "artist", id: 2, scope: picked });
    expect(pickedUrl).toBe("/api/children/artist/2?show=3&with=5&track=8");
    expect(
      parseChildRequest("artist", "2", new URL(pickedUrl, "http://localhost").searchParams)?.scope,
    ).toEqual(picked);
    expect(parseChildRequest("artist", "2", search("with=x&track=-1"))?.scope).toEqual(ANY_SONG);
    expect(childrenUrl({ kind: "song", id: 1, scope: ANY_SONG })).toBe("/api/children/song/1");
    const toured = { ...ANY_SONG, series: 3, tour: 9 };
    const touredUrl = childrenUrl({ kind: "song", id: 1, scope: toured });
    expect(touredUrl).toBe("/api/children/song/1?show=3&tour=9");
    expect(
      parseChildRequest("song", "1", new URL(touredUrl, "http://localhost").searchParams)?.scope,
    ).toEqual(toured);
    // A tour, like dates, is one series' own.
    expect(parseChildRequest("song", "1", search("tour=9"))).toBeNull();
  });

  it("refuses anything else", () => {
    for (const [kind, id, show] of [
      ["show", "1", null],
      ["artist", "0", null],
      ["artist", "12-queen", null],
      ["artist", "1234567890123456", null],
      ["song", "x", null],
      ["song", "1", ""],
      ["song", "1", "abc"],
      ["song", "1", "3-sample"],
    ] as const) {
      expect(parseChildRequest(kind, id, search(show === null ? "" : `show=${show}`))).toBeNull();
    }
    for (const scope of ["e=4", "from=2026-01-01", "to=2026-01-31"]) {
      expect(parseChildRequest("song", "1", search(scope))).toBeNull();
    }
  });
});

describe("GET /api/children", () => {
  afterEach(() => childrenOf.mockReset());

  it("serves a row's children as briefly cached JSON", async () => {
    childrenOf.mockResolvedValue({ rows: [], empty: "episode.noSongs" });
    const response = await get("episode", "7", "?show=3");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
    expect(await response.json()).toEqual({ rows: [], empty: "episode.noSongs" });
    expect(childrenOf).toHaveBeenCalledWith(
      { kind: "episode", id: 7, scope: { series: 3, ...ANY_SONG } },
      expect.any(Function),
      expect.any(Function),
    );
  });

  it("is not found for a malformed address or a row with nothing to open", async () => {
    expect((await get("show", "1")).status).toBe(404);
    expect((await get("song", "1", "?from=2026-01-01")).status).toBe(404);
    expect(childrenOf).not.toHaveBeenCalled();
    childrenOf.mockResolvedValue(null);
    expect((await get("artist", "999999")).status).toBe(404);
  });
});
