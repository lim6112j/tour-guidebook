import { beforeEach, describe, expect, it, vi } from "vitest";

const getServerSession = vi.fn();
const cookieGet = vi.fn();
const cookieSet = vi.fn();
const upsertUser = vi.fn();

vi.mock("next-auth", () => ({ getServerSession: (...args: unknown[]) => getServerSession(...args) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (...args: unknown[]) => cookieGet(...args), set: (...args: unknown[]) => cookieSet(...args) }),
}));
vi.mock("@/lib/db/queries", () => ({ upsertUser: (...args: unknown[]) => upsertUser(...args) }));

import { getCurrentUserId, getOrCreateGuestUserId } from "@/lib/auth/session";

describe("guest session", () => {
  beforeEach(() => {
    getServerSession.mockReset().mockResolvedValue(null);
    cookieGet.mockReset().mockReturnValue(undefined);
    cookieSet.mockReset();
    upsertUser.mockReset().mockResolvedValue(undefined);
  });

  it("prefers an authenticated Google user", async () => {
    getServerSession.mockResolvedValue({ user: { id: "google-user" } });
    await expect(getOrCreateGuestUserId()).resolves.toBe("google-user");
    expect(cookieSet).not.toHaveBeenCalled();
    expect(upsertUser).not.toHaveBeenCalled();
  });

  it("reuses an existing guest cookie and ensures the user exists", async () => {
    cookieGet.mockReturnValue({ value: "guest-existing" });
    await expect(getOrCreateGuestUserId()).resolves.toBe("guest-existing");
    expect(upsertUser).toHaveBeenCalledWith(expect.objectContaining({ id: "guest-existing" }));
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("creates a guest user and cookie when neither exists", async () => {
    const id = await getOrCreateGuestUserId();
    expect(id).toMatch(/^guest-/);
    expect(upsertUser).toHaveBeenCalledWith(expect.objectContaining({ id }));
    expect(cookieSet).toHaveBeenCalledWith("travel_guest_id", id, expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" }));
  });

  it("returns null without creating anything when only reading", async () => {
    await expect(getCurrentUserId()).resolves.toBeNull();
    expect(cookieSet).not.toHaveBeenCalled();
    expect(upsertUser).not.toHaveBeenCalled();
  });
});
