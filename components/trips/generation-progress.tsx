"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { JobProgress, JobStage } from "@/lib/trips/types";

const stages: Array<{ stage: JobStage; label: string }> = [
  { stage: "queued", label: "요청 접수" },
  { stage: "researching", label: "여행 조사" },
  { stage: "composing", label: "장면 구성" },
  { stage: "generating_images", label: "이미지 생성" },
  { stage: "finalizing", label: "화첩 완성" },
];

export function GenerationProgress({ tripId, initialJob }: { tripId: string; initialJob: JobProgress }) {
  const router = useRouter();
  const [job, setJob] = useState(initialJob);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState("");

  async function retry() {
    setRetrying(true);
    setRetryError("");
    try {
      const response = await fetch(`/api/jobs/${job.id}/retry`, { method: "POST" });
      if (!response.ok) {
        setRetryError("작업을 다시 큐에 넣지 못했습니다.");
        return;
      }
      setJob((await response.json()) as JobProgress);
      router.refresh();
    } catch {
      setRetryError("네트워크 오류가 발생했습니다.");
    } finally {
      setRetrying(false);
    }
  }

  useEffect(() => {
    if (job.status === "succeeded") {
      router.push(`/trips/${tripId}`);
      return;
    }
    if (job.status === "failed") return;

    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
        if (!response.ok) return;
        const next = (await response.json()) as JobProgress;
        setJob(next);
        if (next.status === "succeeded") {
          clearInterval(timer);
          router.push(`/trips/${tripId}`);
        }
        if (next.status === "failed") clearInterval(timer);
      } catch {
        // Keep the last known progress; the next poll retries.
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [job.id, job.status, router, tripId]);

  if (job.status === "failed") {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-[#171411] bg-[#fffcf6] p-8 text-center shadow-[0_18px_54px_#18140e14]">
        <p className="mb-3 text-sm tracking-[0.2em] text-[#9a3020]">GENERATION FAILED</p>
        <h1 className="mb-3 text-3xl font-bold">생성에 실패했습니다</h1>
        <p className="mb-6 text-[#657168]">완료된 단계는 보존되어 있습니다. 내 여행에서 다시 시도할 수 있습니다.</p>
        {job.errorCode ? <p className="mb-6 text-xs text-[#17141180]">{job.errorCode}</p> : null}
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={retry} disabled={retrying} className="rounded-full border-2 border-[#171411] bg-[#355c46] px-6 py-3 font-bold text-white disabled:opacity-40">{retrying ? "재시도 준비 중..." : "다시 시도"}</button>
          <Link href="/trips" className="rounded-full border-2 border-[#171411] px-6 py-3 font-bold">내 여행으로 돌아가기</Link>
        </div>
        {retryError ? <p role="alert" className="mt-4 text-sm text-[#9a3020]">{retryError}</p> : null}
      </div>
    );
  }

  const activeIndex = stages.findIndex((item) => item.stage === job.stage);
  return (
    <div className="mx-auto max-w-2xl rounded-3xl border-2 border-[#171411] bg-[#fffcf6] p-6 shadow-[0_18px_54px_#18140e14] md:p-8">
      <p className="mb-3 text-sm tracking-[0.2em] text-[#657168]">MAKING YOUR SCROLL</p>
      <h1 className="mb-6 text-3xl font-bold">여행 화첩을 그리고 있어요</h1>
      <div className="mb-6 h-3 overflow-hidden rounded-full bg-[#ebe1d1]">
        <div className="h-full rounded-full bg-[#355c46] transition-all" style={{ width: `${job.progress}%` }} />
      </div>
      <ol className="grid gap-3">
        {stages.map((item, index) => {
          const complete = index < activeIndex || job.status === "succeeded";
          const active = index === activeIndex;
          return (
            <li key={item.stage} className={`flex items-center gap-3 rounded-2xl border p-4 ${active ? "border-[#171411] bg-[#f5ecde]" : "border-[#1714111f] bg-white/60"}`}>
              <span className={`grid h-8 w-8 place-items-center rounded-full border-2 text-sm font-bold ${complete ? "border-[#355c46] bg-[#355c46] text-white" : active ? "border-[#171411]" : "border-[#17141133] text-[#17141166]"}`}>
                {complete ? "✓" : index + 1}
              </span>
              <span className={complete || active ? "font-bold" : "text-[#17141166]"}>{item.label}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-6 text-center text-sm text-[#657168]">이 페이지를 닫아도 생성은 계속됩니다.</p>
    </div>
  );
}
