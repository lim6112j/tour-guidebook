import type { TripStatus } from "./types";

const allowed: Record<TripStatus, TripStatus[]> = {
  draft: ["queued", "failed"],
  queued: ["researching", "failed"],
  researching: ["composing", "failed"],
  composing: ["generating_images", "failed"],
  generating_images: ["ready", "ready_with_warnings", "failed"],
  ready: [],
  ready_with_warnings: [],
  failed: ["queued"],
};

export function assertTransition(from: TripStatus, to: TripStatus): void {
  if (!allowed[from].includes(to)) {
    throw new Error(`Invalid trip status transition: ${from} → ${to}`);
  }
}

export function isTerminal(status: TripStatus): boolean {
  return status === "ready" || status === "ready_with_warnings";
}
