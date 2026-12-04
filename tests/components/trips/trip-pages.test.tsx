import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUserId = vi.fn();
const listUserTrips = vi.fn();
const getTripEntryForOwner = vi.fn();
const getJobForOwner = vi.fn();
const redirect = vi.fn((_path: string) => {
  throw new Error("NEXT_REDIRECT");
});
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("@/lib/auth/session", () => ({ getCurrentUserId: () => getCurrentUserId() }));
vi.mock("@/lib/trips/service", () => ({
  listUserTrips: (...args: unknown[]) => listUserTrips(...args),
  getTripEntryForOwner: (...args: unknown[]) => getTripEntryForOwner(...args),
  getJobForOwner: (...args: unknown[]) => getJobForOwner(...args),
}));
vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path), notFound: () => notFound() }));

import TripsPage from "@/app/trips/page";
import NewTripPage from "@/app/trips/new/page";
import TripPage from "@/app/trips/[tripId]/page";

describe("trip server pages in guest mode", () => {
  beforeEach(() => {
    getCurrentUserId.mockReset().mockResolvedValue(null);
    listUserTrips.mockReset().mockResolvedValue([]);
    getTripEntryForOwner.mockReset();
    getJobForOwner.mockReset();
    redirect.mockClear();
    notFound.mockClear();
  });

  it("opens the creation page without authentication", async () => {
    expect(NewTripPage()).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
    expect(getCurrentUserId).not.toHaveBeenCalled();
  });

  it("shows an empty trip library for a new guest", async () => {
    await expect(TripsPage()).resolves.toBeTruthy();
    expect(listUserTrips).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("lists trips for an existing guest", async () => {
    getCurrentUserId.mockResolvedValue("guest-existing");
    await TripsPage();
    expect(listUserTrips).toHaveBeenCalledWith("guest-existing");
  });

  it("returns not found for a trip page without a guest session", async () => {
    await expect(TripPage({ params: Promise.resolve({ tripId: "trip-1" }), searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getTripEntryForOwner).not.toHaveBeenCalled();
  });

  it("loads a trip for an existing guest", async () => {
    getCurrentUserId.mockResolvedValue("guest-existing");
    getTripEntryForOwner.mockResolvedValue({ trip: { id: "trip-1" }, details: null, job: { id: "job-1", tripId: "trip-1", status: "queued", stage: "queued", progress: 0, retryCount: 0 } });
    await expect(TripPage({ params: Promise.resolve({ tripId: "trip-1" }), searchParams: Promise.resolve({}) })).resolves.toBeTruthy();
    expect(getTripEntryForOwner).toHaveBeenCalledWith("guest-existing", "trip-1", undefined);
  });
});
