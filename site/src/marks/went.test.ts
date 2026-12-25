import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../messages/en.json";

const { signedInVisitor, markedEventIds } = vi.hoisted(() => ({
  signedInVisitor: vi.fn(),
  markedEventIds: vi.fn(),
}));
vi.mock("@/marks/signed-in-visitor", () => ({ signedInVisitor }));
vi.mock("@/marks/marks", () => ({ markedEventIds }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: "live") =>
    createTranslator({ locale: "en", messages, namespace }),
}));

const { keptToWent } = await import("@/marks/went");
const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];

describe("keptToWent", () => {
  beforeEach(() => {
    signedInVisitor.mockReset();
    markedEventIds.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("keeps a signed-in visitor's concerts when asked, and every one signed out or not asked", async () => {
    signedInVisitor.mockResolvedValue({ person: "p", db: {} });
    markedEventIds.mockResolvedValue([2]);
    expect(await keptToWent(rows, { went: "1" })).toEqual({ rows: [{ id: 2 }], note: null });
    expect(await keptToWent(rows, {})).toEqual({ rows, note: null });
    signedInVisitor.mockResolvedValue(null);
    expect(await keptToWent(rows, { went: "1" })).toEqual({ rows, note: null });
  });

  it("keeps every concert with a note when the marks can't be read", async () => {
    signedInVisitor.mockResolvedValue({ person: "p", db: {} });
    markedEventIds.mockRejectedValue(new Error("down"));
    const kept = await keptToWent(rows, { went: "1" });
    expect(kept.rows).toEqual(rows);
    expect(kept.note).toContain("couldn't be loaded");
  });
});
