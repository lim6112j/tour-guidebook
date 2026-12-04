"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TripVersionSummary } from "@/lib/trips/types";

export function VersionHistory({
  tripId,
  versions,
  selectedVersionId,
}: {
  tripId: string;
  versions: TripVersionSummary[];
  selectedVersionId: string;
}) {
  const router = useRouter();
  const [pendingVersionId, setPendingVersionId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function restore(versionId: string) {
    setPendingVersionId(versionId);
    setError("");
    try {
      const response = await fetch(`/api/trips/${tripId}/versions/${versionId}/restore`, { method: "POST" });
      if (!response.ok) {
        setError("버전을 복원하지 못했습니다.");
        return;
      }
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setPendingVersionId(null);
    }
  }

  return (
    <details className="rounded-2xl border-2 border-[#17141133] bg-[#fffcf6]/80 p-4">
      <summary className="cursor-pointer text-sm font-bold">버전 기록 ({versions.length})</summary>
      <ol className="mt-3 grid gap-2">
        {versions.map((version) => (
          <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1714111f] bg-white/70 p-3 text-sm">
            <Link href={`/trips/${tripId}?version=${version.id}`} className="font-bold underline">
              {version.versionNumber}번째 버전
            </Link>
            <span className="text-xs text-[#657168]">
              {new Date(version.createdAt).toLocaleString("ko-KR")}
              {version.isCurrent ? <span className="ml-2 rounded-full bg-[#355c46] px-2 py-0.5 text-white">현재</span> : null}
            </span>
            {!version.isCurrent && version.id !== selectedVersionId && ["ready", "ready_with_warnings"].includes(version.status) ? (
              <button type="button" disabled={pendingVersionId === version.id} onClick={() => restore(version.id)} className="rounded-full border border-[#171411] px-3 py-1 text-xs font-bold disabled:opacity-40">
                {version.versionNumber}번째 버전 복원
              </button>
            ) : null}
          </li>
        ))}
      </ol>
      {error ? <p role="alert" className="mt-2 text-xs text-[#9a3020]">{error}</p> : null}
    </details>
  );
}
