import { NotFoundError } from "@/lib/trips/errors";
import { findJobById, findTripById } from "@/lib/db/queries";
import type { GenerationJobRow, TripRow } from "@/lib/trips/types";

export async function requireTripOwner(userId: string, tripId: string): Promise<TripRow> {
  if (!userId) throw new NotFoundError();
  const trip = await findTripById(tripId);
  if (!trip || trip.userId !== userId) throw new NotFoundError();
  return trip;
}

export async function requireJobOwner(userId: string, jobId: string): Promise<GenerationJobRow> {
  if (!userId) throw new NotFoundError();
  const job = await findJobById(jobId);
  if (!job || job.userId !== userId) throw new NotFoundError();
  return job;
}
