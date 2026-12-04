import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError } from "@/lib/trips/errors";

const findTripById = vi.fn();
const findJobById = vi.fn();

vi.mock("@/lib/db/queries", () => ({
  findTripById: (...args: unknown[]) => findTripById(...args),
  findJobById: (...args: unknown[]) => findJobById(...args),
}));

import { requireJobOwner, requireTripOwner } from "@/lib/auth/ownership";

describe("ownership guards", () => {
  beforeEach(() => {
    findTripById.mockReset();
    findJobById.mockReset();
  });

  it("returns a trip to its owner", async () => {
    const trip = { id: "trip-1", userId: "user-a" };
    findTripById.mockResolvedValue(trip);
    await expect(requireTripOwner("user-a", "trip-1")).resolves.toEqual(trip);
  });

  it("hides another user's trip with NotFoundError", async () => {
    findTripById.mockResolvedValue({ id: "trip-1", userId: "user-a" });
    await expect(requireTripOwner("user-b", "trip-1")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects unauthenticated access", async () => {
    await expect(requireTripOwner("", "trip-1")).rejects.toBeInstanceOf(NotFoundError);
    expect(findTripById).not.toHaveBeenCalled();
  });

  it("hides another user's job with NotFoundError", async () => {
    findJobById.mockResolvedValue({ id: "job-1", userId: "user-a" });
    await expect(requireJobOwner("user-b", "job-1")).rejects.toBeInstanceOf(NotFoundError);
  });
});
