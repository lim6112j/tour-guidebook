import { beforeEach, describe, expect, it, vi } from "vitest";

const upsertUser = vi.fn();
vi.mock("@/lib/db/queries", () => ({ upsertUser: (...args: unknown[]) => upsertUser(...args) }));

import { provisionAuthUser } from "@/lib/auth/provision";

describe("provisionAuthUser", () => {
  beforeEach(() => upsertUser.mockReset());

  it("creates or updates a user from a Google profile", async () => {
    upsertUser.mockResolvedValue(undefined);
    await provisionAuthUser({ id: "google-sub", email: "user@example.com", name: "User", image: null });
    expect(upsertUser).toHaveBeenCalledWith({ id: "google-sub", email: "user@example.com", name: "User", image: null });
  });

  it("rejects profiles without an id or email", async () => {
    await expect(provisionAuthUser({ id: "", email: "user@example.com" })).rejects.toThrow();
    await expect(provisionAuthUser({ id: "google-sub", email: "" })).rejects.toThrow();
    expect(upsertUser).not.toHaveBeenCalled();
  });
});
