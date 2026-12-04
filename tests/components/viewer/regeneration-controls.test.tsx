import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { RegenerationControls } from "@/components/viewer/regeneration-controls";

afterEach(() => {
  cleanup();
  push.mockReset();
  vi.unstubAllGlobals();
});

describe("RegenerationControls", () => {
  it("requests scene regeneration with a reason", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ tripId: "trip-1", jobId: "job-1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RegenerationControls tripId="trip-1" sceneId="scene-1" />);
    fireEvent.change(screen.getByLabelText("재생성 사유"), { target: { value: "dislike" } });
    fireEvent.click(screen.getByRole("button", { name: "이 장면 다시 그리기" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/trips/trip-1?job=job-1"));
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.reason).toBe("dislike");
  });

  it("requests full regeneration", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ tripId: "trip-1", jobId: "job-2" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RegenerationControls tripId="trip-1" sceneId="scene-1" />);
    fireEvent.click(screen.getByRole("button", { name: "전체 다시 생성" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/trips/trip-1?job=job-2"));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/trips/trip-1/regenerate");
  });
});
