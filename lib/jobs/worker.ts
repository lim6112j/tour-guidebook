import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, lte, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { generationJobs } from "@/lib/db/schema";
import type { GenerationJobRow } from "@/lib/trips/types";

export { publishVersion, runGeneration } from "./run-generation";

const STALE_AFTER_MS = 10 * 60 * 1000;

export async function claimNextJob(workerId: string, now = new Date()): Promise<GenerationJobRow | null> {
  const staleBefore = new Date(now.getTime() - STALE_AFTER_MS);
  return db.transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(generationJobs)
      .where(
        or(
          eq(generationJobs.status, "queued"),
          and(eq(generationJobs.status, "retry_wait"), or(isNull(generationJobs.nextAttemptAt), lte(generationJobs.nextAttemptAt, now))),
          and(eq(generationJobs.status, "running"), or(isNull(generationJobs.heartbeatAt), lt(generationJobs.heartbeatAt, staleBefore))),
        ),
      )
      .orderBy(generationJobs.createdAt)
      .limit(1)
      .for("update", { skipLocked: true });
    if (!job) return null;

    const leaseToken = `${workerId}:${randomUUID()}`;
    const [claimed] = await tx
      .update(generationJobs)
      .set({ status: "running", heartbeatAt: now, updatedAt: now, leaseToken, nextAttemptAt: null })
      .where(eq(generationJobs.id, job.id))
      .returning();
    if (!claimed) return null;
    return {
      ...claimed,
      sceneId: claimed.sceneId ?? undefined,
      failedStage: claimed.failedStage ?? undefined,
      errorCode: claimed.errorCode ?? undefined,
      payload: claimed.payload ?? undefined,
      nextAttemptAt: claimed.nextAttemptAt?.toISOString(),
      leaseToken: claimed.leaseToken ?? undefined,
      baseVersionId: claimed.baseVersionId ?? undefined,
      heartbeatAt: claimed.heartbeatAt?.toISOString(),
      createdAt: claimed.createdAt.toISOString(),
      updatedAt: claimed.updatedAt.toISOString(),
    };
  });
}

export async function runWorkerOnce(deps: Parameters<typeof import("./run-generation").runGeneration>[1]): Promise<string | null> {
  const job = await claimNextJob(`worker-${process.pid}`);
  if (!job) return null;
  const { runGeneration } = await import("./run-generation");
  await runGeneration(job.id, deps);
  return job.id;
}
