import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, lte, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assetCleanupJobs } from "@/lib/db/schema";
import { createAssetStore } from "@/lib/assets/store";
import { logger } from "@/lib/observability/logger";

export async function processAssetCleanupJobs(limit = 20, now = new Date()): Promise<number> {
  const jobs = await db.transaction(async (tx) => {
    const staleBefore = new Date(now.getTime() - 10 * 60 * 1000);
    const rows = await tx
      .select()
      .from(assetCleanupJobs)
      .where(
        or(
          eq(assetCleanupJobs.status, "pending"),
          and(eq(assetCleanupJobs.status, "retry_wait"), or(isNull(assetCleanupJobs.nextAttemptAt), lte(assetCleanupJobs.nextAttemptAt, now))),
          and(eq(assetCleanupJobs.status, "running"), lt(assetCleanupJobs.updatedAt, staleBefore)),
        ),
      )
      .orderBy(assetCleanupJobs.createdAt)
      .limit(limit)
      .for("update", { skipLocked: true });
    const claimed = [];
    for (const row of rows) {
      const [updated] = await tx
        .update(assetCleanupJobs)
        .set({ status: "running", leaseToken: randomUUID(), updatedAt: now })
        .where(eq(assetCleanupJobs.id, row.id))
        .returning();
      if (updated) claimed.push(updated);
    }
    return claimed;
  });

  const store = createAssetStore();
  let completed = 0;
  for (const job of jobs) {
    try {
      await store.delete(job.assetKey);
      await db.delete(assetCleanupJobs).where(eq(assetCleanupJobs.id, job.id));
      completed += 1;
    } catch (error) {
      const attempts = job.attempts + 1;
      await db
        .update(assetCleanupJobs)
        .set({
          status: "retry_wait",
          attempts,
          nextAttemptAt: new Date(now.getTime() + Math.min(300_000, 5_000 * 2 ** (attempts - 1))),
          lastError: error instanceof Error ? error.name : "AssetCleanupError",
          leaseToken: null,
          updatedAt: now,
        })
        .where(eq(assetCleanupJobs.id, job.id));
      logger.warn("asset_cleanup_failed", { jobId: job.id, attempts });
    }
  }
  return completed;
}
