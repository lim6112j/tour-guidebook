import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { assets, generationJobs, hotspots, placeImages, scenes, sources, trips, tripVersions } from "@/lib/db/schema";
import { findJobById, getCurrentTripVersion } from "@/lib/db/queries";
import { locateHotspots } from "@/lib/openrouter/images";
import type { ResearchProvider } from "@/lib/openrouter/research";
import type { ImageSearchProvider } from "@/lib/image-search/brave";
import type { AssetStore } from "@/lib/assets/store";
import { safeFetchImage, validateImageBytes } from "@/lib/assets/safe-image";
import { logger } from "@/lib/observability/logger";
import type {
  GeneratedImage,
  Hotspot,
  JobStage,
  PlaceImage,
  ResearchDraft,
  SceneDraft,
  TripRequest,
  TripVersionDraft,
} from "@/lib/trips/types";

export interface GenerationDependencies {
  researchProvider: ResearchProvider;
  generateImage: (scene: SceneDraft, request: TripRequest, signal: AbortSignal) => Promise<GeneratedImage>;
  locate: typeof locateHotspots;
  imageSearch: ImageSearchProvider;
  assetStore: AssetStore;
  now: () => Date;
}

function extension(contentType: string): string {
  if (contentType.includes("jpeg")) return "jpg";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("svg")) return "svg";
  return "png";
}

function xml(value: string): string {
  return value.replace(/[<>&'\"]/g, (character) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[character] ?? character);
}

function fallbackSvg(scene: SceneDraft): Uint8Array {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="576" viewBox="0 0 1024 576"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ebe1d1"/><stop offset="1" stop-color="#b8c7b4"/></linearGradient></defs><rect width="1024" height="576" fill="url(#g)"/><circle cx="780" cy="140" r="70" fill="#f7f1e3" opacity=".8"/><path d="M0 430 Q220 300 430 410 T860 380 T1024 420 V576 H0Z" fill="#6f8a72" opacity=".65"/><text x="64" y="110" fill="#171411" font-family="sans-serif" font-size="42">${xml(scene.title)}</text><text x="64" y="160" fill="#171411" opacity=".65" font-family="sans-serif" font-size="24">${xml(scene.region)}</text></svg>`;
  return new TextEncoder().encode(svg);
}

async function updateJob(jobId: string, values: Partial<typeof generationJobs.$inferInsert>): Promise<void> {
  await db.update(generationJobs).set({ ...values, updatedAt: new Date() }).where(eq(generationJobs.id, jobId));
}

async function recordAsset(input: {
  key: string;
  body: Uint8Array;
  contentType: string;
  userId: string;
  tripId: string;
  provider: string;
}): Promise<void> {
  await db.insert(assets).values({
    key: input.key,
    userId: input.userId,
    tripId: input.tripId,
    contentType: input.contentType,
    size: input.body.length,
    sha256: createHash("sha256").update(input.body).digest("hex"),
    provider: input.provider,
  });
}

async function downloadThumbnail(url: string, signal: AbortSignal): Promise<{ body: Uint8Array; contentType: string }> {
  if (url.startsWith("data:")) {
    const match = /^data:([^;]+);base64,(.*)$/.exec(url);
    if (!match) throw new Error("Invalid data URL");
    const body = new Uint8Array(Buffer.from(match[2], "base64"));
    validateImageBytes(body, match[1]);
    return { body, contentType: match[1] };
  }
  return safeFetchImage(url, signal);
}

export interface PublishVersionOptions {
  jobId?: string;
  leaseToken?: string;
  expectedCurrentVersionId?: string | null;
}

export async function publishVersion(
  draft: TripVersionDraft,
  options: PublishVersionOptions = {},
): Promise<string> {
  const versionId = randomUUID();
  const status = draft.warnings.length > 0 ? "ready_with_warnings" : "ready";

  await db.transaction(async (tx) => {
    const [trip] = await tx.select().from(trips).where(eq(trips.id, draft.tripId)).limit(1).for("update");
    if (!trip) throw new Error(`Trip not found: ${draft.tripId}`);
    if (
      Object.prototype.hasOwnProperty.call(options, "expectedCurrentVersionId") &&
      (trip.currentVersionId ?? null) !== options.expectedCurrentVersionId
    ) {
      throw new Error("Trip version changed while generation was running");
    }
    const [maxVersion] = await tx
      .select({ value: sql<number>`coalesce(max(${tripVersions.versionNumber}), 0)::int` })
      .from(tripVersions)
      .where(eq(tripVersions.tripId, draft.tripId));

    await tx.insert(tripVersions).values({
      id: versionId,
      tripId: draft.tripId,
      versionNumber: (maxVersion?.value ?? 0) + 1,
      status,
      summary: draft.summary,
      days: draft.days,
      sources: draft.sources,
      warnings: draft.warnings,
      generatedAt: new Date(draft.generatedAt),
    });

    for (const scene of draft.scenes) {
      const sceneId = randomUUID();
      await tx.insert(scenes).values({
        id: sceneId,
        versionId,
        key: scene.key,
        order: scene.order,
        title: scene.title,
        description: scene.description,
        region: scene.region,
        day: scene.day,
        motionPreset: scene.motionPreset,
        backgroundAssetKey: scene.backgroundAssetKey,
      });
      for (const hotspot of scene.hotspots) {
        const hotspotId = randomUUID();
        await tx.insert(hotspots).values({
          id: hotspotId,
          sceneId,
          key: hotspot.key,
          name: hotspot.name,
          nameJa: hotspot.nameJa,
          description: hotspot.description,
          address: hotspot.address,
          mapUrl: hotspot.mapUrl,
          estimatedCost: hotspot.estimatedCost,
          duration: hotspot.duration,
          x: hotspot.x,
          y: hotspot.y,
          radius: hotspot.radius,
          sources: hotspot.sources,
        });
        for (const image of hotspot.images) {
          await tx.insert(placeImages).values({
            id: randomUUID(),
            hotspotId,
            thumbnailUrl: image.thumbnailUrl,
            imageUrl: image.imageUrl,
            sourcePageUrl: image.sourcePageUrl,
            sourceName: image.sourceName,
            width: image.width,
            height: image.height,
            provider: image.provider,
            license: image.license,
            attribution: image.attribution,
          });
        }
      }
    }

    const uniqueSources = new Map(draft.sources.map((source) => [source.url, source]));
    for (const source of uniqueSources.values()) {
      await tx.insert(sources).values({
        id: randomUUID(),
        userId: trip.userId,
        tripId: trip.id,
        url: source.url,
        title: source.title,
        publishedAt: source.publishedAt,
        checkedAt: new Date(source.checkedAt),
        purpose: source.purpose,
      });
    }

    await tx
      .update(trips)
      .set({ currentVersionId: versionId, status, updatedAt: new Date() })
      .where(eq(trips.id, draft.tripId));

    if (options.jobId) {
      const leaseCondition = options.leaseToken ? eq(generationJobs.leaseToken, options.leaseToken) : undefined;
      const [completed] = await tx
        .update(generationJobs)
        .set({ status: "succeeded", stage: "finalizing", progress: 100, heartbeatAt: new Date(), updatedAt: new Date(), leaseToken: null })
        .where(and(eq(generationJobs.id, options.jobId), leaseCondition))
        .returning({ id: generationJobs.id });
      if (!completed) throw new Error("Generation lease is no longer valid");
    }
  });

  return versionId;
}

export async function runGeneration(jobId: string, deps: GenerationDependencies): Promise<void> {
  const job = await findJobById(jobId);
  if (!job) throw new Error(`Job not found: ${jobId}`);
  if (job.status === "succeeded") return;

  let stage: JobStage = "researching";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180_000);
  const signal = controller.signal;

  try {
    const [tripRow] = await db.select().from(trips).where(eq(trips.id, job.tripId)).limit(1);
    const hasCurrentVersion = Boolean(tripRow?.currentVersionId);

    if (job.kind === "scene") {
      stage = "composing";
      await updateJob(jobId, { status: "running", stage, progress: 20, errorCode: null, heartbeatAt: deps.now(), nextAttemptAt: null });
      const baseVersionId = job.baseVersionId ?? (job.payload?.baseVersionId as string | undefined);
      if (!baseVersionId || tripRow?.currentVersionId !== baseVersionId) {
        throw new Error("Scene regeneration base version is no longer current");
      }
      const details = await getCurrentTripVersion(job.userId, job.tripId, baseVersionId);
      const sceneDraft = job.payload?.sceneDraft as SceneDraft | undefined;
      if (!details || !sceneDraft || !job.sceneId) throw new Error("Scene regeneration context is missing");

      stage = "generating_images";
      await updateJob(jobId, { stage, progress: 45, heartbeatAt: deps.now() });
      const image = await deps.generateImage(sceneDraft, job.requestSnapshot, signal);
      const backgroundAssetKey = `trips/${job.tripId}/${job.id}/scenes/${sceneDraft.key}.${extension(image.contentType)}`;
      await deps.assetStore.put(backgroundAssetKey, image.body, image.contentType);
      await recordAsset({ key: backgroundAssetKey, body: image.body, contentType: image.contentType, userId: job.userId, tripId: job.tripId, provider: "openrouter" });

      const positioned = await deps.locate(image, sceneDraft.hotspots, signal);
      const mappedHotspots: Hotspot[] = [];
      for (const hotspot of positioned) {
        let images: PlaceImage[] = [];
        try {
          const found = await deps.imageSearch.search(`${hotspot.name} ${sceneDraft.region}`, 3, signal);
          const stored: PlaceImage[] = [];
          for (const [imageIndex, foundImage] of found.entries()) {
            const thumbnail = await downloadThumbnail(foundImage.thumbnailUrl, signal);
            const key = `trips/${job.tripId}/${job.id}/hotspots/${hotspot.key}-${imageIndex}.${extension(thumbnail.contentType)}`;
            await deps.assetStore.put(key, thumbnail.body, thumbnail.contentType);
            await recordAsset({ key, body: thumbnail.body, contentType: thumbnail.contentType, userId: job.userId, tripId: job.tripId, provider: foundImage.sourceName });
            stored.push({ ...foundImage, thumbnailUrl: `/api/assets/${key}` });
          }
          images = stored;
        } catch (error) {
          logger.warn("hotspot_image_search_failed", { jobId, hotspotKey: hotspot.key, error: error instanceof Error ? error.name : "unknown" });
        }
        mappedHotspots.push({ ...hotspot, id: randomUUID(), images });
      }

      const replacement = {
        key: sceneDraft.key,
        order: sceneDraft.order,
        title: sceneDraft.title,
        description: sceneDraft.description,
        region: sceneDraft.region,
        day: sceneDraft.day,
        motionPreset: sceneDraft.motionPreset,
        backgroundAssetKey,
        hotspots: mappedHotspots,
      };
      const versionScenes: TripVersionDraft["scenes"] = details.scenes
        .filter((scene) => scene.id !== job.sceneId)
        .map((scene) => ({
          key: scene.id,
          order: scene.order,
          title: scene.title,
          description: scene.description,
          region: scene.region,
          day: scene.day,
          motionPreset: scene.motionPreset,
          backgroundAssetKey: scene.backgroundAssetKey,
          hotspots: scene.hotspots,
        }));
      versionScenes.push(replacement);
      versionScenes.sort((left, right) => left.order - right.order);

      stage = "finalizing";
      await updateJob(jobId, { stage, progress: 90, heartbeatAt: deps.now() });
      await publishVersion({
        tripId: job.tripId,
        summary: details.summary,
        days: details.days,
        scenes: versionScenes,
        sources: details.sources,
        generatedAt: deps.now().toISOString(),
        warnings: details.warnings.filter((warning) => warning !== `scene:${sceneDraft.key}`),
      }, { jobId, leaseToken: job.leaseToken, expectedCurrentVersionId: baseVersionId });
      logger.info("scene_regeneration_succeeded", { jobId, tripId: job.tripId, sceneId: job.sceneId });
      return;
    }

    await updateJob(jobId, { status: "running", stage: "researching", progress: 10, errorCode: null, heartbeatAt: deps.now(), nextAttemptAt: null });
    if (!hasCurrentVersion) {
      await db.update(trips).set({ status: "researching", updatedAt: deps.now() }).where(eq(trips.id, job.tripId));
    }

    const persistedResearch = job.payload?.research as ResearchDraft | undefined;
    const research = persistedResearch ?? (await deps.researchProvider.research(job.requestSnapshot, signal));
    await updateJob(jobId, {
      stage: "composing",
      progress: 35,
      payload: { ...(job.payload ?? {}), research },
      heartbeatAt: deps.now(),
    });
    if (!hasCurrentVersion) {
      await db.update(trips).set({ status: "composing", updatedAt: deps.now() }).where(eq(trips.id, job.tripId));
    }
    stage = "composing";

    const persistedScenes = (job.payload?.sceneResults ?? []) as TripVersionDraft["scenes"];
    const versionScenes: TripVersionDraft["scenes"] = [...persistedScenes];
    const completedSceneKeys = new Set(versionScenes.map((scene) => scene.key));
    const persistedWarnings = (job.payload?.warnings ?? []) as string[];
    const warnings = [...new Set([...persistedWarnings])];
    for (const [index, sceneDraft] of research.scenes.entries()) {
      if (completedSceneKeys.has(sceneDraft.key)) continue;
      try {
        const image = await deps.generateImage(sceneDraft, job.requestSnapshot, signal);
        const backgroundAssetKey = `trips/${job.tripId}/${job.id}/scenes/${sceneDraft.key}.${extension(image.contentType)}`;
        await deps.assetStore.put(backgroundAssetKey, image.body, image.contentType);
        await recordAsset({ key: backgroundAssetKey, body: image.body, contentType: image.contentType, userId: job.userId, tripId: job.tripId, provider: "openrouter" });

        const positioned = await deps.locate(image, sceneDraft.hotspots, signal);
        const mappedHotspots: Hotspot[] = [];
        for (const hotspot of positioned) {
          let images: PlaceImage[] = [];
          try {
            const found = await deps.imageSearch.search(`${hotspot.name} ${sceneDraft.region}`, 3, signal);
            const stored: PlaceImage[] = [];
            for (const [imageIndex, foundImage] of found.entries()) {
              const thumbnail = await downloadThumbnail(foundImage.thumbnailUrl, signal);
              const key = `trips/${job.tripId}/${job.id}/hotspots/${hotspot.key}-${imageIndex}.${extension(thumbnail.contentType)}`;
              await deps.assetStore.put(key, thumbnail.body, thumbnail.contentType);
              await recordAsset({ key, body: thumbnail.body, contentType: thumbnail.contentType, userId: job.userId, tripId: job.tripId, provider: foundImage.sourceName });
              stored.push({ ...foundImage, thumbnailUrl: `/api/assets/${key}` });
            }
            images = stored;
          } catch (error) {
            logger.warn("hotspot_image_search_failed", { jobId, hotspotKey: hotspot.key, error: error instanceof Error ? error.name : "unknown" });
          }
          mappedHotspots.push({ ...hotspot, id: randomUUID(), images });
        }

        versionScenes.push({
          key: sceneDraft.key,
          order: sceneDraft.order,
          title: sceneDraft.title,
          description: sceneDraft.description,
          region: sceneDraft.region,
          day: sceneDraft.day,
          motionPreset: sceneDraft.motionPreset,
          backgroundAssetKey,
          hotspots: mappedHotspots,
        });
      } catch (error) {
        warnings.push(`scene:${sceneDraft.key}`);
        logger.warn("scene_generation_failed", { jobId, sceneKey: sceneDraft.key, error: error instanceof Error ? error.name : "unknown" });
        const body = fallbackSvg(sceneDraft);
        const backgroundAssetKey = `trips/${job.tripId}/${job.id}/scenes/${sceneDraft.key}-fallback.svg`;
        await deps.assetStore.put(backgroundAssetKey, body, "image/svg+xml");
        await recordAsset({ key: backgroundAssetKey, body, contentType: "image/svg+xml", userId: job.userId, tripId: job.tripId, provider: "fallback" });
        versionScenes.push({
          key: sceneDraft.key,
          order: sceneDraft.order,
          title: sceneDraft.title,
          description: sceneDraft.description,
          region: sceneDraft.region,
          day: sceneDraft.day,
          motionPreset: sceneDraft.motionPreset,
          backgroundAssetKey,
          hotspots: [],
        });
      }
      completedSceneKeys.add(sceneDraft.key);
      await updateJob(jobId, {
        stage: "generating_images",
        progress: 40 + Math.round(((index + 1) / research.scenes.length) * 50),
        payload: { ...(job.payload ?? {}), research, sceneResults: versionScenes, warnings },
        heartbeatAt: deps.now(),
      });
    }

    if (versionScenes.length > 0 && versionScenes.every((scene) => scene.backgroundAssetKey.endsWith("-fallback.svg"))) {
      throw new Error("Every scene image failed");
    }

    stage = "finalizing";
    if (!hasCurrentVersion) {
      await db.update(trips).set({ status: "generating_images", updatedAt: deps.now() }).where(eq(trips.id, job.tripId));
    }
    await publishVersion({
      tripId: job.tripId,
      summary: research.summary,
      days: research.days,
      scenes: versionScenes,
      sources: research.sources,
      generatedAt: deps.now().toISOString(),
      warnings,
    }, { jobId, leaseToken: job.leaseToken, expectedCurrentVersionId: job.baseVersionId ?? null });
    logger.info("generation_succeeded", { jobId, tripId: job.tripId, scenes: versionScenes.length, warnings: warnings.length });
  } catch (error) {
    const errorCode = error instanceof Error ? error.name : "GenerationError";
    const [trip] = await db.select().from(trips).where(eq(trips.id, job.tripId)).limit(1);
    const retryCount = job.retryCount + 1;
    const retryable = retryCount < job.maxAttempts;
    const nextAttemptAt = retryable
      ? new Date(deps.now().getTime() + Math.min(60_000, 2_000 * 2 ** (retryCount - 1)))
      : null;
    await updateJob(jobId, {
      status: retryable ? "retry_wait" : "failed",
      stage,
      failedStage: stage,
      errorCode,
      retryCount,
      nextAttemptAt,
      heartbeatAt: deps.now(),
    });
    if (!trip?.currentVersionId) {
      await db.update(trips).set({ status: retryable ? "queued" : "failed", updatedAt: deps.now() }).where(eq(trips.id, job.tripId));
    }
    logger[retryable ? "warn" : "error"]("generation_failed", { jobId, tripId: job.tripId, stage, error: errorCode, retryCount });
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
