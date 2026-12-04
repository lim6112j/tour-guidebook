import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { TripVersionSummary } from "@/lib/trips/types";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { VersionHistory } from "@/components/viewer/version-history";

const versions: TripVersionSummary[] = [
  { id: "version-1", versionNumber: 1, status: "ready", createdAt: "2026-12-04T00:00:00.000Z", isCurrent: false },
  { id: "version-2", versionNumber: 2, status: "ready_with_warnings", createdAt: "2026-12-05T00:00:00.000Z", isCurrent: true },
];

afterEach(() => {
  cleanup();
  push.mockReset();
  refresh.mockReset();
  vi.unstubAllGlobals();
});

describe("VersionHistory", () => {
  it("links to saved versions and marks the current version", () => {
    render(<VersionHistory tripId="trip-1" versions={versions} selectedVersionId="version-2" />);
    expect(screen.getByText("현재")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /1번째 버전/ })).toHaveAttribute("href", "/trips/trip-1?version=version-1");
  });

  it("restores an older ready version", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<VersionHistory tripId="trip-1" versions={versions} selectedVersionId="version-2" />);
    fireEvent.click(screen.getByRole("button", { name: "1번째 버전 복원" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/trips/trip-1/versions/version-1/restore", { method: "POST" });
  });
});
