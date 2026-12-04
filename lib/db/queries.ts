import { asc, eq, inArray } from "drizzle-orm";
import { db } from "./client";
import {
  generationJobs,
  hotspots,
  placeImages,
  scenes,
  trips,
  tripVersions,
  users,
} from "./schema";
import type {
  GenerationJobRow,
  Hotspot,
  PlaceImage,
  Scene,
  Source,
  TripDetails,
  TripRow,
  TripVersionSummary,
} from "@/lib/trips/types";

function iso(value: Date): string {
  return value.toISOString();
}

export async function findTripById(tripId: string): Promise<TripRow | null> {
  const [row] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!row) return null;
  return {
    ...row,
    currentVersionId: row.currentVersionId ?? undefined,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export async function findJobById(jobId: string): Promise<GenerationJobRow | null> {
  const [row] = await db.select().from(generationJobs).where(eq(generationJobs.id, jobId)).limit(1);
  if (!row) return null;
  return {
    ...row,
    sceneId: row.sceneId ?? undefined,
    failedStage: row.failedStage ?? undefined,
    errorCode: row.errorCode ?? undefined,
    payload: row.payload ?? undefined,
    nextAttemptAt: row.nextAttemptAt ? iso(row.nextAttemptAt) : undefined,
    leaseToken: row.leaseToken ?? undefined,
    baseVersionId: row.baseVersionId ?? undefined,
    heartbeatAt: row.heartbeatAt ? iso(row.heartbeatAt) : undefined,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export async function upsertUser(input: {
  id: string;
  email: string;
  name?: string | null;
  image?: string | null;
}): Promise<void> {
  await db
    .insert(users)
    .values(input)
    .onConflictDoUpdate({
      target: users.id,
      set: { email: input.email, name: input.name, image: input.image },
    });
}

export async function getCurrentTripVersion(
  userId: string,
  tripId: string,
  versionId?: string,
): Promise<TripDetails | null> {
  const trip = await findTripById(tripId);
  if (!trip || trip.userId !== userId || !trip.currentVersionId) return null;

  const selectedVersionId = versionId ?? trip.currentVersionId;
  const [version] = await db
    .select()
    .from(tripVersions)
    .where(eq(tripVersions.id, selectedVersionId))
    .limit(1);
  if (!version || version.tripId !== trip.id) return null;

  const versionRows = await db
    .select()
    .from(tripVersions)
    .where(eq(tripVersions.tripId, trip.id))
    .orderBy(asc(tripVersions.versionNumber));

  const versions: TripVersionSummary[] = versionRows.map((row) => ({
    id: row.id,
    versionNumber: row.versionNumber,
    status: row.status,
    createdAt: iso(row.createdAt),
    isCurrent: row.id === trip.currentVersionId,
  }));

  const sceneRows = await db
    .select()
    .from(scenes)
    .where(eq(scenes.versionId, version.id))
    .orderBy(asc(scenes.order));

  const sceneIds = sceneRows.map((scene) => scene.id);
  const hotspotRows = sceneIds.length
    ? await db.select().from(hotspots).where(inArray(hotspots.sceneId, sceneIds))
    : [];

  const hotspotIds = hotspotRows.map((hotspot) => hotspot.id);
  const imageRows = hotspotIds.length
    ? await db.select().from(placeImages).where(inArray(placeImages.hotspotId, hotspotIds))
    : [];

  const mappedHotspots: Hotspot[] = hotspotRows.map((hotspot) => ({
    id: hotspot.id,
    key: hotspot.key,
    name: hotspot.name,
    nameJa: hotspot.nameJa ?? undefined,
    description: hotspot.description,
    address: hotspot.address ?? undefined,
    mapUrl: hotspot.mapUrl ?? undefined,
    estimatedCost: hotspot.estimatedCost ?? undefined,
    duration: hotspot.duration ?? undefined,
    x: hotspot.x,
    y: hotspot.y,
    radius: hotspot.radius,
    sources: hotspot.sources as Source[],
    images: imageRows
      .filter((image) => image.hotspotId === hotspot.id)
      .map<PlaceImage>((image) => ({
        id: image.id,
        thumbnailUrl: image.thumbnailUrl,
        imageUrl: image.imageUrl,
        sourcePageUrl: image.sourcePageUrl,
        sourceName: image.sourceName,
        width: image.width ?? undefined,
        height: image.height ?? undefined,
        provider: image.provider ?? undefined,
        license: image.license ?? undefined,
        attribution: image.attribution ?? undefined,
      })),
  }));

  const mappedScenes: Scene[] = sceneRows.map((scene) => ({
    id: scene.id,
    order: scene.order,
    title: scene.title,
    description: scene.description,
    region: scene.region,
    day: scene.day ?? undefined,
    motionPreset: scene.motionPreset,
    backgroundAssetKey: scene.backgroundAssetKey,
    hotspots: mappedHotspots.filter((hotspot) => hotspotRows.find((row) => row.id === hotspot.id)?.sceneId === scene.id),
  }));

  return {
    id: trip.id,
    title: trip.title,
    destination: trip.destination,
    duration: trip.duration,
    status: version.status,
    currentVersionId: version.id,
    versions,
    summary: version.summary,
    days: version.days,
    scenes: mappedScenes,
    sources: version.sources,
    warnings: version.warnings,
    generatedAt: iso(version.generatedAt),
  };
}
