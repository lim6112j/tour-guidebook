import { relations } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  ItineraryDay,
  JobStage,
  JobStatus,
  MotionPreset,
  Source,
  TripRequest,
  TripStatus,
} from "@/lib/trips/types";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name"),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [uniqueIndex("users_email_unique").on(table.email)]);

export const trips = pgTable("trips", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  destination: text("destination").notNull(),
  duration: text("duration").notNull(),
  status: text("status").$type<TripStatus>().notNull().default("draft"),
  requestSnapshot: jsonb("request_snapshot").$type<TripRequest>().notNull(),
  requestFingerprint: text("request_fingerprint").notNull(),
  currentVersionId: text("current_version_id"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [index("trips_user_created_idx").on(table.userId, table.createdAt)]);

export const generationJobs = pgTable("generation_jobs", {
  id: text("id").primaryKey(),
  tripId: text("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"full" | "scene">().notNull().default("full"),
  sceneId: text("scene_id"),
  status: text("status").$type<JobStatus>().notNull().default("queued"),
  stage: text("stage").$type<JobStage>().notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  failedStage: text("failed_stage").$type<JobStage>(),
  errorCode: text("error_code"),
  retryCount: integer("retry_count").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(3),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true, mode: "date" }),
  leaseToken: text("lease_token"),
  baseVersionId: text("base_version_id"),
  requestSnapshot: jsonb("request_snapshot").$type<TripRequest>().notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>(),
  estimatedCostUsd: real("estimated_cost_usd").notNull().default(0),
  heartbeatAt: timestamp("heartbeat_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [index("jobs_status_heartbeat_idx").on(table.status, table.heartbeatAt)]);

export const tripVersions = pgTable("trip_versions", {
  id: text("id").primaryKey(),
  tripId: text("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  versionNumber: integer("version_number").notNull(),
  status: text("status").$type<TripStatus>().notNull(),
  summary: text("summary").notNull(),
  days: jsonb("days").$type<ItineraryDay[]>().notNull().default([]),
  sources: jsonb("sources").$type<Source[]>().notNull().default([]),
  warnings: jsonb("warnings").$type<string[]>().notNull().default([]),
  generatedAt: timestamp("generated_at", { withTimezone: true, mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [uniqueIndex("versions_trip_number_unique").on(table.tripId, table.versionNumber)]);

export const scenes = pgTable("scenes", {
  id: text("id").primaryKey(),
  versionId: text("version_id").notNull().references(() => tripVersions.id, { onDelete: "cascade" }),
  key: text("key"),
  order: integer("order").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  region: text("region").notNull(),
  day: integer("day"),
  motionPreset: text("motion_preset").$type<MotionPreset>().notNull().default("none"),
  backgroundAssetKey: text("background_asset_key").notNull(),
}, (table) => [index("scenes_version_order_idx").on(table.versionId, table.order)]);

export const hotspots = pgTable("hotspots", {
  id: text("id").primaryKey(),
  sceneId: text("scene_id").notNull().references(() => scenes.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  name: text("name").notNull(),
  nameJa: text("name_ja"),
  description: text("description").notNull(),
  address: text("address"),
  mapUrl: text("map_url"),
  estimatedCost: text("estimated_cost"),
  duration: text("duration"),
  x: real("x").notNull(),
  y: real("y").notNull(),
  radius: real("radius").notNull(),
  sources: jsonb("sources").$type<Source[]>().notNull().default([]),
}, (table) => [index("hotspots_scene_idx").on(table.sceneId)]);

export const placeImages = pgTable("place_images", {
  id: text("id").primaryKey(),
  hotspotId: text("hotspot_id").notNull().references(() => hotspots.id, { onDelete: "cascade" }),
  thumbnailUrl: text("thumbnail_url").notNull(),
  imageUrl: text("image_url").notNull(),
  sourcePageUrl: text("source_page_url").notNull(),
  sourceName: text("source_name").notNull(),
  width: integer("width"),
  height: integer("height"),
  assetKey: text("asset_key"),
  provider: text("provider"),
  license: text("license"),
  attribution: text("attribution"),
}, (table) => [index("place_images_hotspot_idx").on(table.hotspotId)]);

export const sources = pgTable("sources", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tripId: text("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  title: text("title").notNull(),
  publishedAt: text("published_at"),
  checkedAt: timestamp("checked_at", { withTimezone: true, mode: "date" }).notNull(),
  purpose: text("purpose").$type<Source["purpose"]>().notNull(),
}, (table) => [index("sources_trip_idx").on(table.tripId)]);

export const assets = pgTable("assets", {
  key: text("key").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tripId: text("trip_id").notNull().references(() => trips.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  sha256: text("sha256").notNull(),
  provider: text("provider"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [index("assets_trip_idx").on(table.tripId)]);

export const assetCleanupJobs = pgTable("asset_cleanup_jobs", {
  id: text("id").primaryKey(),
  assetKey: text("asset_key").notNull(),
  userId: text("user_id").notNull(),
  tripId: text("trip_id").notNull(),
  status: text("status").$type<"pending" | "running" | "retry_wait" | "done">().notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true, mode: "date" }),
  leaseToken: text("lease_token"),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [index("cleanup_status_next_idx").on(table.status, table.nextAttemptAt)]);

export const tripsRelations = relations(trips, ({ many, one }) => ({
  versions: many(tripVersions),
  jobs: many(generationJobs),
  owner: one(users, { fields: [trips.userId], references: [users.id] }),
}));

export const versionsRelations = relations(tripVersions, ({ one, many }) => ({
  trip: one(trips, { fields: [tripVersions.tripId], references: [trips.id] }),
  scenes: many(scenes),
}));

export const scenesRelations = relations(scenes, ({ one, many }) => ({
  version: one(tripVersions, { fields: [scenes.versionId], references: [tripVersions.id] }),
  hotspots: many(hotspots),
}));

export const hotspotsRelations = relations(hotspots, ({ one, many }) => ({
  scene: one(scenes, { fields: [hotspots.sceneId], references: [scenes.id] }),
  images: many(placeImages),
}));

export type UserRow = typeof users.$inferSelect;
export type TripRow = typeof trips.$inferSelect;
export type GenerationJobRow = typeof generationJobs.$inferSelect;
export type TripVersionRow = typeof tripVersions.$inferSelect;
export type SceneRow = typeof scenes.$inferSelect;
export type HotspotRow = typeof hotspots.$inferSelect;
export type PlaceImageRow = typeof placeImages.$inferSelect;
