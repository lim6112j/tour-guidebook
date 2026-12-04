"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RegenerationControls({ tripId, sceneId }: { tripId: string; sceneId?: string }) {
  const router = useRouter();
  const [reason, setReason] = useState("dislike");
  const [pending, setPending] = useState<"scene" | "full" | null>(null);
  const [error, setError] = useState("");

  async function regenerate(kind: "scene" | "full") {
    if (kind === "scene" && !sceneId) return;
    setPending(kind);
    setError("");
    try {
      const endpoint = kind === "scene" ? `/api/scenes/${sceneId}/regenerate` : `/api/trips/${tripId}/regenerate`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const body = (await response.json()) as { jobId?: string; error?: string };
      if (!response.ok || !body.jobId) {
        setError(body.error ?? "재생성을 시작하지 못했습니다.");
        return;
      }
      router.push(`/trips/${tripId}?job=${body.jobId}`);
    } catch {
      setError("네트워크 오류가 발생했습니다.");
    } finally {
      setPending(null);
    }
  }

  return (
    <details className="rounded-2xl border-2 border-[#17141133] bg-[#fffcf6]/80 p-4">
      <summary className="cursor-pointer text-sm font-bold">다시 그리기</summary>
      <div className="mt-3 grid gap-3">
        <label className="grid gap-1 text-xs font-bold" htmlFor="regeneration-reason">
          재생성 사유
          <select id="regeneration-reason" value={reason} onChange={(event) => setReason(event.target.value)} className="rounded-lg border-2 border-[#17141133] bg-white px-3 py-2 text-sm font-normal">
            <option value="dislike">마음에 들지 않음</option>
            <option value="stale_info">정보가 오래됨</option>
            <option value="more_detail">정보 보강</option>
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          {sceneId ? <button type="button" disabled={pending !== null} onClick={() => regenerate("scene")} className="rounded-full border-2 border-[#171411] px-4 py-2 text-xs font-bold disabled:opacity-40">{pending === "scene" ? "요청 중..." : "이 장면 다시 그리기"}</button> : null}
          <button type="button" disabled={pending !== null} onClick={() => regenerate("full")} className="rounded-full border-2 border-[#171411] px-4 py-2 text-xs font-bold disabled:opacity-40">{pending === "full" ? "요청 중..." : "전체 다시 생성"}</button>
        </div>
        <p className="text-xs text-[#657168]">재생성하면 기존 버전은 보존됩니다.</p>
        {error ? <p role="alert" className="text-xs text-[#9a3020]">{error}</p> : null}
      </div>
    </details>
  );
}
