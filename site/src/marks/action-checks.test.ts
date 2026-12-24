import { beforeEach, describe, expect, it, vi } from "vitest";

const { signedInVisitor } = vi.hoisted(() => ({ signedInVisitor: vi.fn() }));
vi.mock("@/marks/signed-in-visitor", () => ({ signedInVisitor }));
vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/account/auth", () => ({ siteAuth: () => null }));

const { setFavorite } = await import("@/marks/favorite-actions");
const { setConcertMark } = await import("@/marks/actions");

describe("the actions' checks", () => {
  beforeEach(() => signedInVisitor.mockReset());

  it("refuse a favorite no page sends before asking who is signed in", async () => {
    // A request may send any values, whatever the types say.
    const send = setFavorite as (kind: unknown, ref: unknown, on: unknown) => Promise<unknown>;
    await expect(send("constructor", "x", true)).rejects.toThrow();
    await expect(send("song", 12, true)).rejects.toThrow();
    await expect(send("song", "x", "yes")).rejects.toThrow();
    expect(signedInVisitor).not.toHaveBeenCalled();
  });

  it("refuse a concert mark no page sends before asking who is signed in", async () => {
    const send = setConcertMark as (eventId: unknown, marked: unknown) => Promise<unknown>;
    await expect(send("7", true)).rejects.toThrow();
    await expect(send(7, "yes")).rejects.toThrow();
    expect(signedInVisitor).not.toHaveBeenCalled();
  });

  it("answer null to a valid request with no one signed in", async () => {
    signedInVisitor.mockResolvedValue(null);
    expect(await setFavorite("song", "x", true)).toBeNull();
    expect(await setConcertMark(7, true)).toBeNull();
  });
});
