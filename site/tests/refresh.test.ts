import { afterEach, describe, expect, it, vi } from "vitest";

const revalidateTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidateTag, cacheLife: () => {}, cacheTag: () => {} }));

const { POST } = await import("@/app/api/refresh/route");

const refresh = (authorization?: string) =>
  POST(
    new Request("http://localhost/api/refresh", {
      method: "POST",
      headers: authorization ? { authorization } : {},
    }),
  );

describe("POST /api/refresh", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    revalidateTag.mockClear();
  });

  it("is not there unless a token is configured", async () => {
    vi.stubEnv("REFRESH_TOKEN", "");
    expect((await refresh("Bearer ")).status).toBe(404);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("refuses a missing or wrong token", async () => {
    vi.stubEnv("REFRESH_TOKEN", "secret");
    expect((await refresh()).status).toBe(401);
    expect((await refresh("Bearer secre")).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("expires every loaded-data query at once for the right token", async () => {
    vi.stubEnv("REFRESH_TOKEN", "secret");
    expect((await refresh("Bearer secret")).status).toBe(204);
    expect(revalidateTag).toHaveBeenCalledExactlyOnceWith("loaded-data", { expire: 0 });
  });
});
