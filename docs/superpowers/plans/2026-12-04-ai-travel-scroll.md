# AI Travel Scroll Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Google-authenticated web service that researches a trip with OpenRouter, turns it into a saved animated travel scroll with clickable real-image hotspots, and reopens saved trips without AI calls.

**Architecture:** Next.js App Router provides server-rendered trip pages and API routes. A PostgreSQL-backed worker performs staged research, scene image generation, hotspot localization, and image search through injectable provider adapters. The viewer renders a static generated background plus lightweight SVG/CSS motion layers and stores all completed results for zero-AI reopening.

**Tech Stack:** Next.js App Router, React, TypeScript, Tailwind CSS, Auth.js, Drizzle ORM, PostgreSQL, Zod, Vitest, Testing Library, Playwright, OpenRouter API, Brave Search Image API, S3-compatible object storage.

**Spec:** `docs/superpowers/specs/2026-12-04-ai-travel-scroll-design.md`

## Global Constraints

- Korean UI; Japanese place names may appear alongside Korean names.
- API keys exist only in server environment variables and are never sent to the browser.
- Every trip, version, scene, hotspot, image, job, and asset query is scoped by authenticated `user_id`.
- Saved trip `GET /api/trips/:id` performs zero OpenRouter or image-search calls.
- Initial beta limits: one concurrent generation job per user, three generations per user per day, estimated API cost cap of 10 USD per user per day.
- Scene backgrounds are static generated images; only SVG/CSS layers animate.
- Regeneration creates a new version and never overwrites the current version on failure.
- Direct editing of scenes, hotspots, and itineraries is out of scope for the first release.
- `prefers-reduced-motion` is respected and animation can be disabled.
- Viewer styling follows `https://flipbook.page/`: warm paper `#f7f1e3`, ink `#171411`, panel `#ebe1d1`, surface `#fffcf6`, a central 16:9 stage, minimal chrome, 2px ink borders, rounded cards, and floating controls.
- External search images display source and original page; search results are not assumed to grant commercial reuse rights.
- Do not commit, push, or mutate Git state unless the user explicitly requests it.

## Review Focus

- Malformed or oversized natural-language input is rejected before any paid provider call. Covered by Task 1 validation tests and Task 3 API tests.
- A user who guesses another user's trip URL receives 404 and no trip metadata. Covered by Task 2 ownership tests and Task 8 E2E.
- Provider timeout or partial scene failure leaves a readable prior version and a resumable job. Covered by Task 5 failure tests and Task 6 worker tests.
- Hotspot coordinates outside the image, overlapping other hotspots, or too small to tap are rejected. Covered by Task 5 locator tests.
- Reopening a saved trip never calls AI/search providers, including after a process restart. Covered by Task 6 query test and Task 8 E2E.

## File Structure

### Application and API
- Create: `app/layout.tsx` — root layout, fonts, providers, reduced-motion-safe global styles.
- Create: `app/page.tsx` — marketing entry and links to login/trip creation.
- Create: `app/login/page.tsx` — Google sign-in entry.
- Create: `app/trips/page.tsx` — authenticated trip library.
- Create: `app/trips/new/page.tsx` — authenticated trip creation form.
- Create: `app/trips/[tripId]/page.tsx` — saved trip viewer or generation progress.
- Create: `app/api/auth/[...nextauth]/route.ts` — Auth.js handlers.
- Create: `app/api/trips/route.ts` — list/create trips.
- Create: `app/api/trips/[tripId]/route.ts` — read/delete a trip.
- Create: `app/api/trips/[tripId]/regenerate/route.ts` — create a new full-generation version.
- Create: `app/api/scenes/[sceneId]/regenerate/route.ts` — regenerate one scene into a new version.
- Create: `app/api/jobs/[jobId]/route.ts` — read owned job progress.

### Domain, database, and services
- Create: `lib/trips/types.ts` — canonical trip, scene, hotspot, image, job, provider, and error types.
- Create: `lib/trips/errors.ts` — typed `NotFoundError`, `ProviderTimeoutError`, and `SceneGenerationError`.
- Create: `lib/trips/validation.ts` — Zod request schemas and provider-result validators.
- Create: `lib/trips/state-machine.ts` — allowed status transitions and terminal-state helpers.
- Create: `lib/trips/policy.ts` — quota constants, fingerprinting, and estimated-cost policy.
- Create: `lib/auth/config.ts` — Auth.js Google configuration and session type augmentation.
- Create: `lib/auth/ownership.ts` — authenticated owner checks.
- Create: `lib/db/schema.ts` — Drizzle tables, relations, and enums.
- Create: `lib/db/client.ts` — database client.
- Create: `lib/db/queries.ts` — owner-scoped trip/version/job/asset operations.
- Create: `lib/db/migrations/` — SQL migrations generated by Drizzle Kit.
- Create: `lib/openrouter/client.ts` — server-only OpenRouter transport.
- Create: `lib/openrouter/research.ts` — web-grounded research and structured parsing.
- Create: `lib/openrouter/images.ts` — scene image generation and vision localization.
- Create: `lib/image-search/brave.ts` — Brave image search adapter.
- Create: `lib/assets/store.ts` — object-storage upload/read/delete adapter.
- Create: `lib/jobs/run-generation.ts` — staged generation orchestration.
- Create: `lib/jobs/worker.ts` — job claiming, heartbeat, retry, and stale-job handling.
- Create: `lib/observability/logger.ts` — redacted structured logs and metrics hooks.

### UI components
- Create: `components/trips/trip-library.tsx` — trip cards, filters, and status display.
- Create: `components/trips/trip-create-form.tsx` — natural-language and structured inputs.
- Create: `components/trips/generation-progress.tsx` — polling progress and retry entry.
- Create: `components/viewer/travel-scroll.tsx` — viewer state and keyboard/swipe navigation.
- Create: `components/viewer/scene-canvas.tsx` — background, motion layers, and hotspots.
- Create: `components/viewer/motion-layer.tsx` — SVG/CSS animation presets.
- Create: `components/viewer/hotspot-detail.tsx` — real images, place details, and sources.
- Create: `components/viewer/scene-navigation.tsx` — arrows, thumbnails, and contents drawer.
- Create: `components/viewer/version-history.tsx` — read-only previous-version selection.

### Tests and configuration
- Create: `tests/unit/trips/validation.test.ts`
- Create: `tests/unit/trips/state-machine.test.ts`
- Create: `tests/unit/trips/policy.test.ts`
- Create: `tests/unit/auth/ownership.test.ts`
- Create: `tests/unit/openrouter/research.test.ts`
- Create: `tests/unit/openrouter/images.test.ts`
- Create: `tests/unit/image-search/brave.test.ts`
- Create: `tests/integration/api/trips.test.ts`
- Create: `tests/integration/api/regeneration.test.ts`
- Create: `tests/integration/jobs/generation.test.ts`
- Create: `tests/integration/db/saved-trip.test.ts`
- Create: `tests/components/trips/trip-flows.test.tsx`
- Create: `tests/components/viewer/travel-scroll.test.tsx`
- Create: `tests/e2e/travel-scroll.spec.ts`
- Create: `playwright.config.ts`
- Create: `vitest.config.ts`
- Create: `.env.example` with empty values only.
- Create: `docker-compose.test.yml` for PostgreSQL integration tests.

---

### Task 1: Foundation, Canonical Types, and Input Validation

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`
- Create: `app/layout.tsx`, `app/page.tsx`
- Create: `vitest.config.ts`, `playwright.config.ts`, `.env.example`, `docker-compose.test.yml`
- Create: `lib/trips/types.ts`, `lib/trips/errors.ts`, `lib/trips/validation.ts`, `lib/trips/state-machine.ts`, `lib/trips/policy.ts`
- Test: `tests/unit/trips/validation.test.ts`, `tests/unit/trips/state-machine.test.ts`, `tests/unit/trips/policy.test.ts`

**Interfaces:**
- Produces: `TripRequest`, `TripStatus`, `JobStage`, `Scene`, `Hotspot`, `PlaceImage`, `TripDetails`, `TripSummary`, `GenerationJob`, `JobProgress`, `TripRow`, `GenerationJobRow`, `TripVersionSummary`, `TripVersionDraft`, `SceneDraft`, `HotspotDraft`, `ResearchDraft`, `GeneratedImage`, `PositionedHotspot`, `MotionPreset`, `RegenerationReason`.
- Produces: `parseTripRequest(input: unknown): TripRequest`.
- Produces: `assertTransition(from: TripStatus, to: TripStatus): void`.
- Produces: `requestFingerprint(request: TripRequest): string`.
- Produces: `canStartGeneration(activeJobs: number, dailyGenerations: number, estimatedDailyCostUsd: number, newEstimatedCostUsd: number): boolean`.

- [ ] **Step 1: Scaffold the project and test runners**
  - Create the package manifest with scripts `dev`, `build`, `lint`, `test`, `typecheck`, `db:migrate:test`, and `test:e2e`.
  - Configure TypeScript strict mode, Next.js App Router, Tailwind, Vitest, Playwright, and empty-valued `.env.example`.
  - Add the root layout and a minimal landing page linking to login and `/trips/new`.
  - Run `npm install`, then `npm run typecheck`; expected: dependency installation succeeds and typecheck exits 0 on the minimal app.

- [ ] **Step 2: Write failing validation tests**
  - Assert `parseTripRequest` accepts destination `규슈`, duration `3박 4일`, travelers `2`, interests `["온천", "음식"]`.
  - Assert it rejects empty destination, request text over 2,000 characters, travelers outside 1–20, and unknown interest values.
  - Assert no whitespace-only destination is normalized into a valid request.

- [ ] **Step 3: Write failing state-machine and policy tests**
  - Assert `researching → composing` and `generating_images → ready_with_warnings` succeed.
  - Assert `ready → researching`, `failed → ready`, and `ready_with_warnings → researching` throw.
  - Assert `canStartGeneration(1, 0, 0, 1)` is false; `(0, 3, 0, 1)` is false; `(0, 0, 9.5, 0.6)` is false; `(0, 2, 2, 0.6)` is true.

- [ ] **Step 4: Run focused tests**
  - Run: `npm test -- tests/unit/trips`
  - Expected: FAIL because modules/functions do not exist.

- [ ] **Step 5: Implement types, schemas, transitions, and policy**
  - Add exact constants `MAX_REQUEST_CHARS = 2000`, `MAX_CONCURRENT_JOBS = 1`, `MAX_DAILY_GENERATIONS = 3`, and `MAX_DAILY_ESTIMATED_COST_USD = 10`.
  - Normalize destination/request whitespace, sort and deduplicate interests before fingerprinting, and hash with SHA-256.
  - Keep provider-facing and browser-facing types free of secrets.

- [ ] **Step 6: Run tests and typecheck**
  - Run: `npm test -- tests/unit/trips && npm run typecheck`
  - Expected: all focused tests PASS; typecheck exits 0.

- [ ] **Step 7: Review working tree without committing**
  - Run: `git status --short` if a repository exists; otherwise list created files.
  - Expected: only Task 1 files are present.

---

### Task 2: Database Schema, Google Authentication, and Ownership

**Files:**
- Create: `lib/db/schema.ts`, `lib/db/client.ts`, `lib/db/migrations/`
- Create: `lib/auth/config.ts`, `lib/auth/ownership.ts`, `types/next-auth.d.ts`, `app/api/auth/[...nextauth]/route.ts`, `app/login/page.tsx`
- Test: `tests/unit/auth/ownership.test.ts`, `tests/integration/db/saved-trip.test.ts`

**Interfaces:**
- Consumes: `TripStatus`, `JobStage` from Task 1.
- Produces: `requireTripOwner(userId: string, tripId: string): Promise<TripRow>`.
- Produces: `requireJobOwner(userId: string, jobId: string): Promise<GenerationJobRow>`.
- Produces: `getCurrentTripVersion(userId: string, tripId: string): Promise<TripDetails | null>`.
- Database tables: `users`, `sessions`, `generation_jobs`, `trip_versions`, `scenes`, `hotspots`, `place_images`, `sources`, `assets`.

- [ ] **Step 1: Write failing ownership tests**
  - Seed two users and one trip owned by user A.
  - Assert `requireTripOwner("user-b", trip.id)` throws `NotFoundError`.
  - Assert `requireTripOwner("user-a", trip.id)` returns the trip.
  - Assert unauthenticated access is rejected by the ownership boundary.

- [ ] **Step 2: Write failing saved-trip query test**
  - Seed a ready trip with two scenes and a hotspot.
  - Assert `getCurrentTripVersion` returns ordered scenes, normalized hotspot coordinates, image keys, and source URLs.
  - Assert it never invokes provider clients; use spies that throw if called.

- [ ] **Step 3: Run focused tests**
  - Run: `npm test -- tests/unit/auth/ownership.test.ts tests/integration/db/saved-trip.test.ts`
  - Expected: FAIL because schema/auth/query modules do not exist.

- [ ] **Step 4: Implement schema, Auth.js, and owner-scoped queries**
  - Add foreign keys from every trip-owned table to `users.id`; add cascades for child rows.
  - Enforce 24-hour reuse by querying recent ready versions under the user quota lock; do not add a unique constraint that would block intentional same-day regeneration.
  - Configure Auth.js Google provider, JWT/session strategy, and server-only secret access.
  - Return 404 rather than 403 for another user's resource ID.
  - Generate the initial Drizzle migration and test-database compose configuration.

- [ ] **Step 5: Run tests, migration check, and typecheck**
  - Run: `npm test -- tests/unit/auth/ownership.test.ts tests/integration/db/saved-trip.test.ts && npm run db:migrate:test && npm run typecheck`
  - Expected: tests PASS, migration applies cleanly, typecheck exits 0.

---

### Task 3: Trip API, Job State, Idempotency, and Quotas

**Files:**
- Create: `app/api/trips/route.ts`, `app/api/trips/[tripId]/route.ts`, `app/api/jobs/[jobId]/route.ts`
- Create: `lib/db/queries.ts` additions for trip/job creation and quota counting.
- Test: `tests/integration/api/trips.test.ts`

**Interfaces:**
- Consumes: `parseTripRequest`, `requestFingerprint`, `canStartGeneration`, `assertTransition`.
- Produces: `createTripGeneration(input: unknown, userId: string): Promise<{ tripId: string; jobId: string; reusedTripId?: string }>`.
- Produces: `listUserTrips(userId: string): Promise<TripSummary[]>`.
- Produces: `getJobForOwner(userId: string, jobId: string): Promise<JobProgress>`.
- Produces: `deleteTripForOwner(userId: string, tripId: string): Promise<void>`.

- [ ] **Step 1: Write failing API integration tests**
  - Assert valid creation returns 201 with owned `tripId` and `jobId`, and persists a `queued` job.
  - Assert an identical request from the same user within 24 hours returns the existing ready trip without creating a second job.
  - Assert explicit `regenerate: true` bypasses the 24-hour reuse path.
  - Assert the fourth daily generation returns 429 and creates no job.
  - Assert a second concurrent job returns 409.
  - Assert another user's job/trip GET returns 404 and delete returns 404 without side effects.

- [ ] **Step 2: Run focused tests**
  - Run: `npm test -- tests/integration/api/trips.test.ts`
  - Expected: FAIL because route handlers and query functions do not exist.

- [ ] **Step 3: Implement transactional trip/job creation**
  - Validate input before database or provider access.
  - Lock the user quota row while counting active jobs and current-day generations.
  - Reuse only a `ready` or `ready_with_warnings` trip created within 24 hours for the same normalized fingerprint.
  - Persist request snapshot, fingerprint, estimated cost, status `draft`, then job status `queued` in one transaction.
  - Add ownership checks to every route and redact provider errors from responses.

- [ ] **Step 4: Implement list/read/delete routes**
  - List only the current user's trips, ordered by `created_at desc`.
  - GET job returns `stage`, `progress`, `status`, `failed_stage`, and safe `error_code`; never return raw provider responses.
  - Delete confirms ownership and removes the trip; enqueue asset cleanup separately.

- [ ] **Step 5: Run tests and typecheck**
  - Run: `npm test -- tests/integration/api/trips.test.ts && npm run typecheck`
  - Expected: tests PASS; typecheck exits 0.

---

### Task 4: OpenRouter Research and Structured Trip Composition

**Files:**
- Create: `lib/openrouter/client.ts`, `lib/openrouter/research.ts`
- Modify: `lib/trips/validation.ts` with provider-result schemas.
- Test: `tests/unit/openrouter/research.test.ts`

**Interfaces:**
- Consumes: `TripRequest` from Task 1.
- Produces: `ResearchProvider` with `research(request: TripRequest, signal: AbortSignal): Promise<ResearchDraft>`.
- Produces: `ResearchDraft` containing itinerary days, scene drafts, hotspot drafts, and cited sources.
- Produces: `OpenRouterResearchProvider` implementing `ResearchProvider`.

- [ ] **Step 1: Write failing provider tests with mocked transport**
  - Return a valid grounded response with one onsen scene, one food hotspot, and two source URLs.
  - Assert the provider enables web search and requests structured output.
  - Assert malformed JSON, missing source URLs, empty scenes, and unsupported status values are rejected.
  - Assert an `AbortSignal` timeout rejects with `ProviderTimeoutError`.
  - Assert prompts never contain API keys or the authenticated user's email.

- [ ] **Step 2: Run focused tests**
  - Run: `npm test -- tests/unit/openrouter/research.test.ts`
  - Expected: FAIL because provider modules do not exist.

- [ ] **Step 3: Implement transport and structured parsing**
  - Use a server-only OpenRouter client with a configurable timeout and one bounded retry for transient failures.
  - Require each place claim to include at least one source URL and `checked_at`.
  - Validate provider output with Zod before returning `ResearchDraft`.
  - Cap scenes at 8, hotspots per scene at 6, and sources per place at 5.

- [ ] **Step 4: Run tests and typecheck**
  - Run: `npm test -- tests/unit/openrouter/research.test.ts && npm run typecheck`
  - Expected: tests PASS; typecheck exits 0.

---

### Task 5: Scene Images, Hotspot Localization, and Real Image Search

**Files:**
- Create: `lib/openrouter/images.ts`, `lib/image-search/brave.ts`, `lib/assets/store.ts`
- Modify: `lib/trips/validation.ts` with image/location schemas.
- Test: `tests/unit/openrouter/images.test.ts`, `tests/unit/image-search/brave.test.ts`

**Interfaces:**
- Consumes: `SceneDraft`, `HotspotDraft`, `ResearchDraft` from Task 4.
- Produces: `generateSceneImage(scene: SceneDraft, request: TripRequest, signal: AbortSignal): Promise<GeneratedImage>`.
- Produces: `locateHotspots(image: GeneratedImage, hotspots: HotspotDraft[], signal: AbortSignal): Promise<PositionedHotspot[]>`.
- Produces: `ImageSearchProvider` with `search(query: string, limit: number, signal: AbortSignal): Promise<PlaceImage[]>`.
- Produces: `AssetStore` with `put(key: string, body: Uint8Array, contentType: string): Promise<string>`, `get(key: string): Promise<Uint8Array>`, and `delete(key: string): Promise<void>`.

- [ ] **Step 1: Write failing image-generation tests**
  - Assert `generateSceneImage` sends a watercolor/animation-inspired prompt with no studio characters or logos.
  - Assert `locateHotspots` accepts coordinates in `[0,1]`, rejects out-of-bounds/overlapping hotspots, and enlarges tap targets to at least 44 px at a 1024 px reference width.
  - Assert an image-provider error preserves the prior scene result and raises a typed `SceneGenerationError`.

- [ ] **Step 2: Write failing image-search tests**
  - Assert `BraveImageSearchProvider.search("규슈 온천", 3)` maps thumbnail URL, original page, source, and dimensions.
  - Assert missing thumbnails are dropped and duplicate original pages are removed.
  - Assert provider 429/timeout raises a typed error and no secret appears in logs.

- [ ] **Step 3: Run focused tests**
  - Run: `npm test -- tests/unit/openrouter/images.test.ts tests/unit/image-search/brave.test.ts`
  - Expected: FAIL because provider modules do not exist.

- [ ] **Step 4: Implement image, vision, search, and storage adapters**
  - Generate one static 16:9 background per scene, then use a vision model to localize hotspots against the actual generated image.
  - Validate `x`, `y`, and `radius` after localization; retry localization once, then mark the scene with a warning rather than inventing coordinates.
  - Query Brave with Korean/Japanese place names and store at most three images per hotspot.
  - Upload generated images and allowed thumbnails to object storage; persist source metadata with each asset.

- [ ] **Step 5: Run tests and typecheck**
  - Run: `npm test -- tests/unit/openrouter/images.test.ts tests/unit/image-search/brave.test.ts && npm run typecheck`
  - Expected: tests PASS; typecheck exits 0.

---

### Task 6: Worker Orchestration, Versioning, and Failure Recovery

**Files:**
- Create: `lib/jobs/run-generation.ts`, `lib/jobs/worker.ts`, `lib/observability/logger.ts`
- Modify: `lib/db/queries.ts` with job claim/heartbeat and version publication.
- Test: `tests/integration/jobs/generation.test.ts`

**Interfaces:**
- Consumes: `ResearchProvider`, `generateSceneImage`, `locateHotspots`, `ImageSearchProvider`, `AssetStore`.
- Produces: `runGeneration(jobId: string, deps: GenerationDependencies): Promise<void>`.
- Produces: `claimNextJob(workerId: string): Promise<GenerationJobRow | null>`.
- Produces: `publishVersion(tripId: string, version: TripVersionDraft): Promise<string>`.
- Produces: `GenerationDependencies` containing the four provider/store interfaces plus clock and logger.

- [ ] **Step 1: Write failing orchestration tests with fake providers**
  - Assert successful execution transitions `queued → researching → composing → generating_images → ready`.
  - Assert a single scene-image failure produces `ready_with_warnings`, preserves successful scenes, and records a resumable warning.
  - Assert research failure produces `failed` at `researching`, increments retry count once, and does not publish a version.
  - Assert publishing a new version leaves the previous `current_version_id` unchanged until the transaction commits.
  - Assert a job whose heartbeat is older than 10 minutes can be reclaimed and a second worker cannot claim it.

- [ ] **Step 2: Write failing saved-trip restart test**
  - Complete a generation, clear process memory, reopen the trip through `getCurrentTripVersion`, and assert provider call counts remain zero.
  - Assert all scene images and hotspot thumbnails resolve from stored asset keys.

- [ ] **Step 3: Run focused tests**
  - Run: `npm test -- tests/integration/jobs/generation.test.ts tests/integration/db/saved-trip.test.ts`
  - Expected: FAIL because worker/orchestration modules do not exist.

- [ ] **Step 4: Implement staged worker and atomic publication**
  - Claim jobs with a database lease, update heartbeat between stages, and release/retry with exponential backoff.
  - Persist each completed stage so retries resume from `failed_stage`.
  - Build the new version off to the side; in one transaction insert version/scenes/hotspots/images/sources/assets and update the trip's current version and status.
  - Keep the current version readable if generation fails.
  - Record duration, provider call count, retry count, and redacted error codes per stage.

- [ ] **Step 5: Run tests, integration database checks, and typecheck**
  - Run: `npm test -- tests/integration/jobs/generation.test.ts tests/integration/db/saved-trip.test.ts && npm run typecheck`
  - Expected: tests PASS; typecheck exits 0.

---

### Task 7: Trip Library, Creation Form, and Generation Progress UI

**Files:**
- Create: `app/trips/page.tsx`, `app/trips/new/page.tsx`
- Create: `components/trips/trip-library.tsx`, `components/trips/trip-create-form.tsx`, `components/trips/generation-progress.tsx`
- Test: `tests/components/trips/trip-flows.test.tsx`

**Interfaces:**
- Consumes: `listUserTrips`, `createTripGeneration`, `getJobForOwner` from Tasks 2–3.
- Produces: `TripLibrary({ trips }: { trips: TripSummary[] })`.
- Produces: `TripCreateForm()` submitting to `POST /api/trips`.
- Produces: `GenerationProgress({ tripId, initialJob }: { tripId: string; initialJob: JobProgress })`.

- [ ] **Step 1: Write failing component tests**
  - Assert unauthenticated users are redirected to login by the server page.
  - Assert the form shows destination, natural-language request, duration, travelers, budget, transport, and interests.
  - Assert client validation prevents empty submission before fetch.
  - Assert progress renders all five stages and navigates to `/trips/:tripId` when status becomes `ready` or `ready_with_warnings`.
  - Assert API 409/429 responses show Korean messages without raw provider details.

- [ ] **Step 2: Run focused tests**
  - Run: `npm test -- tests/components/trips/trip-flows.test.tsx`
  - Expected: FAIL because components do not exist.

- [ ] **Step 3: Implement server pages and client components**
  - Use server components for authenticated initial data and client components only for interaction.
  - Poll `GET /api/jobs/:jobId` every 2 seconds while non-terminal; stop polling on unmount or terminal state.
  - Show estimated cost and beta limits before submission.
  - Provide links to resume an existing identical trip instead of silently creating a duplicate.

- [ ] **Step 4: Run tests and typecheck**
  - Run: `npm test -- tests/components/trips/trip-flows.test.tsx && npm run typecheck`
  - Expected: tests PASS; typecheck exits 0.

---

### Task 8: Animated Scroll Viewer, Hotspots, and Navigation

**Files:**
- Create: `app/trips/[tripId]/page.tsx`
- Create: `components/viewer/travel-scroll.tsx`, `components/viewer/scene-canvas.tsx`, `components/viewer/motion-layer.tsx`, `components/viewer/hotspot-detail.tsx`, `components/viewer/scene-navigation.tsx`
- Test: `tests/components/viewer/travel-scroll.test.tsx`, `tests/e2e/travel-scroll.spec.ts`

**Interfaces:**
- Consumes: `TripDetails`, `Scene`, `Hotspot`, `PlaceImage` from Tasks 1–2.
- Produces: `TravelScroll({ trip }: { trip: TripDetails })`.
- Produces: `MotionLayer({ preset, disabled }: { preset: MotionPreset; disabled: boolean })`.
- Produces: `HotspotDetail({ hotspot }: { hotspot: Hotspot })`.

- [ ] **Step 1: Write failing viewer component tests**
  - Seed three scenes; assert next/previous buttons and ArrowLeft/ArrowRight update the visible scene.
  - Assert selecting a contents item jumps to that scene.
  - Assert clicking a hotspot opens its real image, place description, source link, and map link.
  - Assert motion is disabled when the toggle is off or `prefers-reduced-motion` matches.
  - Assert hotspots remain clickable above the motion layer and have accessible names.
  - Assert no network request is made when switching between already-loaded scenes.

- [ ] **Step 2: Write failing E2E tests with seeded data and mocked providers**
  - Log in as a seeded test user, open a ready trip, navigate three scenes, open a hotspot, disable animation, and reload.
  - Assert the selected scene or a shareable `?scene=` URL survives reload.
  - Assert user B receives 404 when opening user A's trip URL.
  - Assert the ready-trip page load produces zero requests to OpenRouter/Brave endpoints.

- [ ] **Step 3: Run focused tests**
  - Run: `npm test -- tests/components/viewer/travel-scroll.test.tsx`
  - Expected: FAIL because viewer components do not exist.

- [ ] **Step 4: Implement viewer and motion presets**
  - Render background, motion SVG/CSS, and hotspot controls as separate layers.
  - Implement fade/slide transitions, swipe gestures, keyboard navigation, thumbnail strip, and mobile contents drawer.
  - Preserve scene index in the URL query without exposing private data.
  - Implement `leaves`, `steam`, `water`, `clouds`, `snow`, and `light` presets with capped particle counts.
  - Apply the Flipbook-inspired paper palette, central 16:9 stage, minimal chrome, 2px ink borders, rounded cards, and floating scene controls.
  - Lazy-load hotspot thumbnails and provide an image-unavailable state.

- [ ] **Step 5: Run component, E2E, accessibility, and type checks**
  - Run: `npm test -- tests/components/viewer/travel-scroll.test.tsx && npm run test:e2e && npm run typecheck`
  - Expected: tests PASS; no critical accessibility violations; typecheck exits 0.

---

### Task 9: Regeneration, Version History, Deletion, and Final Verification

**Files:**
- Create: `app/api/trips/[tripId]/regenerate/route.ts`, `app/api/scenes/[sceneId]/regenerate/route.ts`
- Create: `components/viewer/version-history.tsx`
- Modify: `components/trips/trip-library.tsx`, `app/trips/[tripId]/page.tsx`
- Test: `tests/integration/api/regeneration.test.ts`, `tests/e2e/travel-scroll.spec.ts`

**Interfaces:**
- Consumes: `createTripGeneration`, `publishVersion`, owner checks, and worker from Tasks 2–6.
- Produces: `regenerateTrip(userId: string, tripId: string, reason: RegenerationReason): Promise<{ tripId: string; jobId: string }>`.
- Produces: `regenerateScene(userId: string, sceneId: string, reason: RegenerationReason): Promise<{ tripId: string; jobId: string }>`.
- Produces: `VersionHistory({ versions }: { versions: TripVersionSummary[] })`.

- [ ] **Step 1: Write failing regeneration integration tests**
  - Assert full regeneration creates a new job and version while the old version remains current during generation.
  - Assert scene regeneration copies unchanged scenes into a new version and replaces only the selected scene after success.
  - Assert failed regeneration leaves `current_version_id` unchanged.
  - Assert another user's trip/scene IDs return 404 and create no jobs.
  - Assert regeneration obeys the same concurrency, daily-count, and estimated-cost limits as initial generation.

- [ ] **Step 2: Run focused tests**
  - Run: `npm test -- tests/integration/api/regeneration.test.ts`
  - Expected: FAIL because regeneration routes/services do not exist.

- [ ] **Step 3: Implement regeneration and read-only version history**
  - Require a reason enum of `stale_info`, `dislike`, or `more_detail`.
  - Return the existing trip/job for progress display rather than creating a separate trip card.
  - Copy unchanged scenes by reference in the new version draft; never mutate old rows.
  - Add a version selector that opens saved versions read-only; restoring a version creates a new current-version pointer only after ownership and readiness checks.

- [ ] **Step 4: Run final automated verification**
  - Run: `npm run lint && npm test && npm run db:migrate:test && npm run test:e2e && npm run build`
  - Expected: lint exits 0, all tests PASS, migration succeeds, E2E passes, production build succeeds.

- [ ] **Step 5: Perform manual visual and operational verification**
  - Open desktop and mobile viewports for the trip library, generation progress, viewer, hotspot detail, and version history.
  - Verify animation toggle, reduced motion, keyboard navigation, swipe, image fallback, and long Korean/Japanese labels.
  - Inspect logs to confirm secrets and raw provider responses are absent.
  - Record provider configuration still required for deployment: `OPENROUTER_API_KEY`, `BRAVE_SEARCH_API_KEY`, Google OAuth credentials, database URL, object-storage credentials, and `AUTH_SECRET`.

- [ ] **Step 6: Report results without committing**
  - Run: `git status --short` and `git diff --stat` if a repository exists.
  - Report changed paths, exact test/build outcomes, and any deployment credentials or provider limitations that remain.
