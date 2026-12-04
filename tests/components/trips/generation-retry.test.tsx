import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { JobProgress } from "@/lib/trips/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
import { GenerationProgress } from "@/components/trips/generation-progress";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("GenerationProgress retry", () => {
  it("retries a failed job through the API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "job-1", tripId: "trip-1", status: "queued", stage: "queued", progress: 0, retryCount: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const job: JobProgress = { id: "job-1", tripId: "trip-1", status: "failed", stage: "researching", progress: 10, failedStage: "researching", retryCount: 1 };
    render(<GenerationProgress tripId="trip-1" initialJob={job} />);
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/api/jobs/job-1/retry", { method: "POST" }));
  });
});
