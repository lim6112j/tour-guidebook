export const INTERESTS = ["온천", "음식", "자연", "문화", "가족", "커플", "사진", "쇼핑"] as const;
export type Interest = (typeof INTERESTS)[number];

export const TRANSPORT_MODES = ["public", "car", "mixed", "unspecified"] as const;
export type TransportMode = (typeof TRANSPORT_MODES)[number];

export type TripStatus = "draft" | "queued" | "researching" | "composing" | "generating_images" | "ready" | "ready_with_warnings" | "failed";
export type JobStatus = "queued" | "running" | "retry_wait" | "succeeded" | "failed";
export type JobStage = "queued" | "researching" | "composing" | "generating_images" | "finalizing";
export type MotionPreset = "leaves" | "steam" | "water" | "clouds" | "snow" | "light" | "none";
export type RegenerationReason = "stale_info" | "dislike" | "more_detail";

export interface TripRequest {
  destination: string;
  requestText: string;
  duration: string;
  startDate?: string;
  travelers: number;
  budgetKrw?: number;
  transport: TransportMode;
  interests: Interest[];
}

export interface Source {
  id: string;
  url: string;
  title: string;
  publishedAt?: string;
  checkedAt: string;
  purpose: "place" | "price" | "hours" | "transport" | "general";
}

export interface ItineraryDay {
  day: number;
  title: string;
  summary: string;
  sceneKeys: string[];
}

export interface HotspotDraft {
  key: string;
  name: string;
  nameJa?: string;
  description: string;
  address?: string;
  mapUrl?: string;
  estimatedCost?: string;
  duration?: string;
  sources: Source[];
}

export interface SceneDraft {
  key: string;
  order: number;
  title: string;
  description: string;
  region: string;
  day?: number;
  motionPreset: MotionPreset;
  imagePrompt: string;
  hotspots: HotspotDraft[];
}

export interface ResearchDraft {
  destination: string;
  summary: string;
  days: ItineraryDay[];
  scenes: SceneDraft[];
  sources: Source[];
}

export interface GeneratedImage {
  body: Uint8Array;
  contentType: string;
  width: number;
  height: number;
  prompt: string;
}

export interface PositionedHotspot extends HotspotDraft {
  x: number;
  y: number;
  radius: number;
}

export interface PlaceImage {
  id: string;
  thumbnailUrl: string;
  imageUrl: string;
  sourcePageUrl: string;
  sourceName: string;
  width?: number;
  height?: number;
  provider?: string;
  license?: string;
  attribution?: string;
}

export interface Hotspot extends PositionedHotspot {
  id: string;
  images: PlaceImage[];
}

export interface Scene {
  id: string;
  order: number;
  title: string;
  description: string;
  region: string;
  day?: number;
  motionPreset: MotionPreset;
  backgroundAssetKey: string;
  hotspots: Hotspot[];
}

export interface TripVersionSummary {
  id: string;
  versionNumber: number;
  status: TripStatus;
  createdAt: string;
  isCurrent: boolean;
}

export interface TripDetails {
  id: string;
  title: string;
  destination: string;
  duration: string;
  status: TripStatus;
  currentVersionId: string;
  versions: TripVersionSummary[];
  summary: string;
  days: ItineraryDay[];
  scenes: Scene[];
  sources: Source[];
  warnings: string[];
  generatedAt: string;
}

export interface TripSummary {
  id: string;
  title: string;
  destination: string;
  duration: string;
  status: TripStatus;
  coverAssetKey?: string;
  currentJobId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobProgress {
  id: string;
  tripId: string;
  status: JobStatus;
  stage: JobStage;
  progress: number;
  failedStage?: JobStage;
  errorCode?: string;
  retryCount: number;
  maxAttempts?: number;
  nextAttemptAt?: string;
  leaseToken?: string;
  baseVersionId?: string;
}

export interface GenerationJob extends JobProgress {
  maxAttempts: number;
  userId: string;
  kind: "full" | "scene";
  sceneId?: string;
  requestSnapshot: TripRequest;
  payload?: Record<string, unknown>;
  estimatedCostUsd: number;
  heartbeatAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripRow {
  id: string;
  userId: string;
  title: string;
  destination: string;
  duration: string;
  status: TripStatus;
  requestSnapshot: TripRequest;
  requestFingerprint: string;
  currentVersionId?: string;
  createdAt: string;
  updatedAt: string;
}

export type GenerationJobRow = GenerationJob;

export interface TripVersionDraft {
  tripId: string;
  summary: string;
  days: ItineraryDay[];
  scenes: Array<Omit<Scene, "id"> & { key?: string }>;
  sources: Source[];
  generatedAt: string;
  warnings: string[];
}

export interface AssetRecord {
  key: string;
  contentType: string;
  size: number;
  sha256: string;
}
