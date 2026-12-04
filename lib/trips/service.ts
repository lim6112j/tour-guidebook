import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { assetCleanupJobs, assets, generationJobs, scenes, trips, tripVersions } from "@/lib/db/schema";
import { processAssetCleanupJobs } from "@/lib/jobs/cleanup";
import { getCurrentTripVersion } from "@/lib/db/queries";
import { requireJobOwner, requireTripOwner } from "@/lib/auth/ownership";
import { canStartGeneration, requestFingerprint } from "./policy";
import { parseTripRequest } from "./validation";
import { ConflictError, NotFoundError, QuotaExceededError, ValidationError } from "./errors";
import type { JobProgress, RegenerationReason, SceneDraft, TripSummary } from "./types";

const createBodySchema = z.object({
  request: z.unknown(),
  regenerate: z.boolean().optional().default(false),
});

const ESTIMATED_GENERATION_COST_USD = 0.6;
const ACTIVE_JOB_STATUSES = ["queued", "running", "retry_wait"] as const;

export async function createTripGeneration(
  input: unknown,
  userId: string,
): Promise<{ tripId: string; jobId: string; reusedTripId?: string }> {
  const parsedBody = createBodySchema.safeParse(input);
  if (!parsedBody.success) throw new ValidationError("여행 요청 형식이 올바르지 않습니다.");
  const request = parseTripRequest(parsedBody.data.request);
  const fingerprint = requestFingerprint(request);

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);

    if (!parsedBody.data.regenerate) {
      const [reusable] = await tx
        .select({ trip: trips })
        .from(trips)
        .innerJoin(tripVersions, eq(trips.currentVersionId, tripVersions.id))
        .where(
          and(
            eq(trips.userId, userId),
            eq(trips.requestFingerprint, fingerprint),
            inArray(trips.status, ["ready", "ready_with_warnings"]),
            gte(tripVersions.generatedAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
          ),
        )
        .orderBy(desc(tripVersions.generatedAt))
        .limit(1);
      if (reusable) {
        const [latestJob] = await tx
          .select()
          .from(generationJobs)
          .where(eq(generationJobs.tripId, reusable.trip.id))
          .orderBy(desc(generationJobs.createdAt))
          .limit(1);
        return { tripId: reusable.trip.id, jobId: latestJob?.id ?? "", reusedTripId: reusable.trip.id };
      }
    }

    const [active] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(generationJobs)
      .where(and(eq(generationJobs.userId, userId), inArray(generationJobs.status, [...ACTIVE_JOB_STATUSES])));
    if ((active?.count ?? 0) >= 1) throw new ConflictError();

    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const [daily] = await tx
      .select({
        count: sql<number>`count(*)::int`,
        cost: sql<number>`coalesce(sum(${generationJobs.estimatedCostUsd}), 0)::float`,
      })
      .from(generationJobs)
      .where(and(eq(generationJobs.userId, userId), gte(generationJobs.createdAt, dayStart)));

    if (!canStartGeneration(0, daily?.count ?? 0, daily?.cost ?? 0, ESTIMATED_GENERATION_COST_USD)) {
      throw new QuotaExceededError();
    }

    const tripId = randomUUID();
    const jobId = randomUUID();
    const now = new Date();
    await tx.insert(trips).values({
      id: tripId,
      userId,
      title: `${request.destination} ${request.duration}`,
      destination: request.destination,
      duration: request.duration,
      status: "draft",
      requestSnapshot: request,
      requestFingerprint: fingerprint,
      createdAt: now,
      updatedAt: now,
    });
    await tx.insert(generationJobs).values({
      id: jobId,
      tripId,
      userId,
      kind: "full",
      status: "queued",
      stage: "queued",
      progress: 0,
      requestSnapshot: request,
      estimatedCostUsd: ESTIMATED_GENERATION_COST_USD,
      createdAt: now,
      updatedAt: now,
    });
    await tx.update(trips).set({ status: "queued", updatedAt: now }).where(eq(trips.id, tripId));
    return { tripId, jobId };
  });
}

export async function listUserTrips(userId: string): Promise<TripSummary[]> {
  const rows = await db.select().from(trips).where(eq(trips.userId, userId)).orderBy(desc(trips.createdAt));
  const jobs = rows.length
    ? await db
        .select()
        .from(generationJobs)
        .where(and(eq(generationJobs.userId, userId), inArray(generationJobs.status, [...ACTIVE_JOB_STATUSES])))
    : [];
  return rows.map((trip) => {
    const job = jobs.find((candidate) => candidate.tripId === trip.id);
    return {
      id: trip.id,
      title: trip.title,
      destination: trip.destination,
      duration: trip.duration,
      status: trip.status,
      currentJobId: job?.id,
      createdAt: trip.createdAt.toISOString(),
      updatedAt: trip.updatedAt.toISOString(),
    };
  });
}

export async function getTripForOwner(userId: string, tripId: string) {
  await requireTripOwner(userId, tripId);
  return getCurrentTripVersion(userId, tripId);
}

export async function getTripEntryForOwner(userId: string, tripId: string, versionId?: string): Promise<{
  trip: TripSummary;
  job?: JobProgress;
  details: Awaited<ReturnType<typeof getCurrentTripVersion>>;
} | null> {
  const trip = await requireTripOwner(userId, tripId);
  const [latestJob] = await db
    .select()
    .from(generationJobs)
    .where(eq(generationJobs.tripId, tripId))
    .orderBy(desc(generationJobs.createdAt))
    .limit(1);
  const details = await getCurrentTripVersion(userId, tripId, versionId);
  return {
    trip: {
      id: trip.id,
      title: trip.title,
      destination: trip.destination,
      duration: trip.duration,
      status: trip.status,
      currentJobId: latestJob?.id,
      createdAt: trip.createdAt,
      updatedAt: trip.updatedAt,
    },
    job: latestJob
      ? {
          id: latestJob.id,
          tripId: latestJob.tripId,
          status: latestJob.status,
          stage: latestJob.stage,
          progress: latestJob.progress,
          failedStage: latestJob.failedStage ?? undefined,
          errorCode: latestJob.errorCode ?? undefined,
          retryCount: latestJob.retryCount,
          maxAttempts: latestJob.maxAttempts,
          nextAttemptAt: latestJob.nextAttemptAt?.toISOString(),
        }
      : undefined,
    details,
  };
}

export async function getJobForOwner(userId: string, jobId: string): Promise<JobProgress> {
  const job = await requireJobOwner(userId, jobId);
  return {
    id: job.id,
    tripId: job.tripId,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    failedStage: job.failedStage,
    errorCode: job.errorCode,
    retryCount: job.retryCount,
    maxAttempts: job.maxAttempts,
    nextAttemptAt: job.nextAttemptAt,
  };
}

export async function retryJobForOwner(userId: string, jobId: string): Promise<JobProgress> {
  const job = await requireJobOwner(userId, jobId);
  if (!["failed", "retry_wait"].includes(job.status)) throw new ConflictError("재시도할 수 없는 작업입니다.");
  const now = new Date();
  await db
    .update(generationJobs)
    .set({
      status: "queued",
      stage: job.failedStage ?? "queued",
      progress: 0,
      failedStage: null,
      errorCode: null,
      nextAttemptAt: null,
      maxAttempts: Math.max(job.maxAttempts, job.retryCount + 1),
      heartbeatAt: null,
      leaseToken: null,
      updatedAt: now,
    })
    .where(eq(generationJobs.id, job.id));
  return getJobForOwner(userId, jobId);
}

const regenerationReasonSchema = z.enum(["stale_info", "dislike", "more_detail"]);

async function assertRegenerationQuota(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: string,
): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
  const [active] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(generationJobs)
    .where(and(eq(generationJobs.userId, userId), inArray(generationJobs.status, [...ACTIVE_JOB_STATUSES])));
  if ((active?.count ?? 0) >= 1) throw new ConflictError();

  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const [daily] = await tx
    .select({
      count: sql<number>`count(*)::int`,
      cost: sql<number>`coalesce(sum(${generationJobs.estimatedCostUsd}), 0)::float`,
    })
    .from(generationJobs)
    .where(and(eq(generationJobs.userId, userId), gte(generationJobs.createdAt, dayStart)));
  if (!canStartGeneration(0, daily?.count ?? 0, daily?.cost ?? 0, ESTIMATED_GENERATION_COST_USD)) {
    throw new QuotaExceededError();
  }
}

export async function regenerateTrip(
  userId: string,
  tripId: string,
  reasonInput: unknown,
): Promise<{ tripId: string; jobId: string }> {
  const reason = regenerationReasonSchema.parse(reasonInput) as RegenerationReason;
  const trip = await requireTripOwner(userId, tripId);
  return db.transaction(async (tx) => {
    await assertRegenerationQuota(tx, userId);
    const jobId = randomUUID();
    const now = new Date();
    await tx.insert(generationJobs).values({
      id: jobId,
      tripId: trip.id,
      userId,
      kind: "full",
      status: "queued",
      stage: "queued",
      progress: 0,
      requestSnapshot: trip.requestSnapshot,
      payload: { reason, baseVersionId: trip.currentVersionId ?? null },
      baseVersionId: trip.currentVersionId,
      estimatedCostUsd: ESTIMATED_GENERATION_COST_USD,
      createdAt: now,
      updatedAt: now,
    });
    return { tripId: trip.id, jobId };
  });
}

export async function regenerateScene(
  userId: string,
  sceneId: string,
  reasonInput: unknown,
): Promise<{ tripId: string; jobId: string }> {
  const reason = regenerationReasonSchema.parse(reasonInput) as RegenerationReason;
  const [row] = await db
    .select({ scene: scenes, version: tripVersions, trip: trips })
    .from(scenes)
    .innerJoin(tripVersions, eq(scenes.versionId, tripVersions.id))
    .innerJoin(trips, eq(tripVersions.tripId, trips.id))
    .where(eq(scenes.id, sceneId))
    .limit(1);
  if (!row || row.trip.userId !== userId) throw new NotFoundError();

  const details = await getCurrentTripVersion(userId, row.trip.id);
  const currentVersion = details?.versions.find((version) => version.isCurrent);
  if (!details || !currentVersion || currentVersion.id !== row.version.id) throw new NotFoundError();
  const scene = details.scenes.find((candidate) => candidate.id === sceneId);
  if (!scene) throw new NotFoundError();

  const sceneDraft: SceneDraft = {
    key: scene.id,
    order: scene.order,
    title: scene.title,
    description: scene.description,
    region: scene.region,
    day: scene.day,
    motionPreset: scene.motionPreset,
    imagePrompt: `${scene.title}, ${scene.region}, ${scene.description}, hand-painted watercolor animation-inspired travel scene`,
    hotspots: scene.hotspots.map((hotspot) => ({
      key: hotspot.key,
      name: hotspot.name,
      nameJa: hotspot.nameJa,
      description: hotspot.description,
      address: hotspot.address,
      mapUrl: hotspot.mapUrl,
      estimatedCost: hotspot.estimatedCost,
      duration: hotspot.duration,
      sources: hotspot.sources,
    })),
  };

  return db.transaction(async (tx) => {
    await assertRegenerationQuota(tx, userId);
    const jobId = randomUUID();
    const now = new Date();
    await tx.insert(generationJobs).values({
      id: jobId,
      tripId: row.trip.id,
      userId,
      kind: "scene",
      sceneId,
      status: "queued",
      stage: "queued",
      progress: 0,
      requestSnapshot: row.trip.requestSnapshot,
      payload: { reason, sceneDraft, baseVersionId: currentVersion.id },
      baseVersionId: currentVersion.id,
      estimatedCostUsd: ESTIMATED_GENERATION_COST_USD,
      createdAt: now,
      updatedAt: now,
    });
    return { tripId: row.trip.id, jobId };
  });
}

export async function restoreTripVersion(userId: string, tripId: string, versionId: string): Promise<void> {
  await requireTripOwner(userId, tripId);
  const [version] = await db
    .select()
    .from(tripVersions)
    .where(eq(tripVersions.id, versionId))
    .limit(1);
  if (!version || version.tripId !== tripId || !["ready", "ready_with_warnings"].includes(version.status)) {
    throw new NotFoundError("복원할 수 있는 버전을 찾을 수 없습니다.");
  }
  await db
    .update(trips)
    .set({ currentVersionId: version.id, status: version.status, updatedAt: new Date() })
    .where(eq(trips.id, tripId));
}

export async function deleteTripForOwner(userId: string, tripId: string): Promise<void> {
  await requireTripOwner(userId, tripId);
  await db.transaction(async (tx) => {
    const [active] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(generationJobs)
      .where(and(eq(generationJobs.tripId, tripId), inArray(generationJobs.status, [...ACTIVE_JOB_STATUSES])));
    if ((active?.count ?? 0) > 0) throw new ConflictError("생성 중인 여행은 삭제할 수 없습니다.");

    const storedAssets = await tx.select({ key: assets.key }).from(assets).where(eq(assets.tripId, tripId));
    if (storedAssets.length > 0) {
      await tx.insert(assetCleanupJobs).values(
        storedAssets.map((asset) => ({
          id: randomUUID(),
          assetKey: asset.key,
          userId,
          tripId,
          status: "pending" as const,
        })),
      );
    }
    await tx.delete(trips).where(eq(trips.id, tripId));
  });
  await processAssetCleanupJobs();
}
