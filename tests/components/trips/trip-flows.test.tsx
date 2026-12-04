import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { JobProgress, TripSummary } from "@/lib/trips/types";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), redirect: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireUserId: vi.fn() }));

import { TripCreateForm } from "@/components/trips/trip-create-form";
import { GenerationProgress } from "@/components/trips/generation-progress";
import { TripLibrary } from "@/components/trips/trip-library";

beforeEach(() => {
  push.mockReset();
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const job: JobProgress = {
  id: "job-1",
  tripId: "trip-1",
  status: "running",
  stage: "researching",
  progress: 10,
  retryCount: 0,
};

describe("TripCreateForm", () => {
  it("renders structured and natural-language inputs", () => {
    render(<TripCreateForm />);
    expect(screen.getByLabelText("목적지")).toBeInTheDocument();
    expect(screen.getByLabelText("자연어 요청")).toBeInTheDocument();
    expect(screen.getByLabelText("기간")).toBeInTheDocument();
    expect(screen.getByLabelText("여행 인원")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "온천" })).toBeInTheDocument();
  });

  it("prevents empty destination submission before fetch", async () => {
    render(<TripCreateForm />);
    fireEvent.click(screen.getByRole("button", { name: "화첩 만들기" }));
    expect(await screen.findByText("목적지를 입력해 주세요.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("posts a valid request and navigates to the trip", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ tripId: "trip-1", jobId: "job-1" }), { status: 201 }));
    render(<TripCreateForm />);
    fireEvent.change(screen.getByLabelText("목적지"), { target: { value: "규슈" } });
    fireEvent.change(screen.getByLabelText("기간"), { target: { value: "3박 4일" } });
    fireEvent.click(screen.getByRole("button", { name: "화첩 만들기" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/trips/trip-1"));
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
    expect(body.request.destination).toBe("규슈");
    expect(body.request.interests).toContain("온천");
  });

  it("shows a Korean quota error without raw provider details", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: "생성 한도를 초과했습니다." }), { status: 429 }));
    render(<TripCreateForm />);
    fireEvent.change(screen.getByLabelText("목적지"), { target: { value: "규슈" } });
    fireEvent.change(screen.getByLabelText("기간"), { target: { value: "3박 4일" } });
    fireEvent.click(screen.getByRole("button", { name: "화첩 만들기" }));
    expect(await screen.findByText("생성 한도를 초과했습니다.")).toBeInTheDocument();
  });
});

describe("GenerationProgress", () => {
  it("renders all stages and navigates when ready", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ ...job, status: "succeeded", stage: "finalizing", progress: 100 }), { status: 200 }),
    );
    render(<GenerationProgress tripId="trip-1" initialJob={job} />);
    expect(screen.getByText("여행 조사")).toBeInTheDocument();
    expect(screen.getByText("장면 구성")).toBeInTheDocument();
    expect(screen.getByText("이미지 생성")).toBeInTheDocument();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/trips/trip-1"), { timeout: 3000 });
  });

  it("shows a retry state for failed jobs", () => {
    render(<GenerationProgress tripId="trip-1" initialJob={{ ...job, status: "failed", failedStage: "researching", errorCode: "ProviderTimeoutError" }} />);
    expect(screen.getByText("생성에 실패했습니다")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "내 여행으로 돌아가기" })).toHaveAttribute("href", "/trips");
  });
});

describe("TripLibrary", () => {
  it("shows trip status and links", () => {
    const trips: TripSummary[] = [
      {
        id: "trip-1",
        title: "규슈 3박 4일",
        destination: "규슈",
        duration: "3박 4일",
        status: "ready",
        createdAt: "2026-12-04T00:00:00.000Z",
        updatedAt: "2026-12-04T00:00:00.000Z",
      },
    ];
    render(<TripLibrary trips={trips} />);
    expect(screen.getByText("규슈 3박 4일")).toBeInTheDocument();
    expect(screen.getByText("완성")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "화첩 열기" })).toHaveAttribute("href", "/trips/trip-1");
  });
});
