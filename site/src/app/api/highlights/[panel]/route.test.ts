import { afterEach, describe, expect, it, vi } from "vitest";
import { parseStatsQuery } from "@/stats/stats-query";

const panelRows = vi.hoisted(() => vi.fn());
vi.mock("@/stats/panels", () => ({ panelRows }));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));

const { GET } = await import("@/app/api/highlights/[panel]/route");

const get = (panel: string, query = "") =>
  GET(new Request(`http://localhost/api/highlights/${panel}${query}`), {
    params: Promise.resolve({ panel }),
  });

describe("GET /api/highlights", () => {
  afterEach(() => panelRows.mockReset());

  it("serves a popover's rows as briefly cached JSON", async () => {
    const rows = [{ key: "1", kind: "episode", href: "/episodes/1", text: "Jan 1, 2026" }];
    panelRows.mockResolvedValue(rows);
    const response = await get("song", "?show=sample-show&rec=isrc%3AX1");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
    expect(await response.json()).toEqual(rows);
    expect(panelRows).toHaveBeenCalledWith(
      {
        subject: { panel: "song", rec: "isrc:X1" },
        query: parseStatsQuery({ show: "sample-show" }),
      },
      expect.any(Function),
    );
  });

  it("is not found for an address no popover has, without counting anything", async () => {
    expect((await get("episode", "?show=sample-show&id=1")).status).toBe(404);
    expect((await get("song", "?rec=a")).status).toBe(404);
    expect(panelRows).not.toHaveBeenCalled();
  });

  it("is not found for a popover the page couldn't have", async () => {
    panelRows.mockResolvedValue(null);
    expect((await get("artist", "?show=sample-show&id=999999")).status).toBe(404);
  });
});
