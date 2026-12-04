import { createHash } from "node:crypto";
import type { TripRequest } from "./types";

export const MAX_CONCURRENT_JOBS = 1;
export const MAX_DAILY_GENERATIONS = 3;
export const MAX_DAILY_ESTIMATED_COST_USD = 10;

export function canStartGeneration(
  activeJobs: number,
  dailyGenerations: number,
  estimatedDailyCostUsd: number,
  newEstimatedCostUsd: number,
): boolean {
  return (
    activeJobs < MAX_CONCURRENT_JOBS &&
    dailyGenerations < MAX_DAILY_GENERATIONS &&
    estimatedDailyCostUsd + newEstimatedCostUsd <= MAX_DAILY_ESTIMATED_COST_USD
  );
}

export function requestFingerprint(request: TripRequest): string {
  const canonical = {
    ...request,
    destination: request.destination.trim(),
    requestText: request.requestText.trim(),
    interests: [...request.interests].sort(),
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}
