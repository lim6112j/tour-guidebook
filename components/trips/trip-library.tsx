import Link from "next/link";
import type { TripStatus, TripSummary } from "@/lib/trips/types";

const statusLabels: Record<TripStatus, string> = {
  draft: "준비 중",
  queued: "대기 중",
  researching: "조사 중",
  composing: "구성 중",
  generating_images: "이미지 생성 중",
  ready: "완성",
  ready_with_warnings: "완성 (일부 경고)",
  failed: "실패",
};

export function TripLibrary({ trips }: { trips: TripSummary[] }) {
  if (trips.length === 0) {
    return (
      <div className="rounded-3xl border-2 border-dashed border-[#17141140] bg-[#fffcf6]/70 p-12 text-center">
        <h2 className="mb-3 text-2xl font-bold">아직 만든 화첩이 없어요</h2>
        <p className="mb-6 text-[#657168]">가고 싶은 여행을 알려주시면 AI가 화첩으로 그려드릴게요.</p>
        <Link href="/trips/new" className="rounded-full border-2 border-[#171411] bg-[#355c46] px-6 py-3 font-bold text-white">첫 화첩 만들기</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {trips.map((trip) => (
        <article key={trip.id} className="overflow-hidden rounded-3xl border-2 border-[#171411] bg-[#fffcf6] shadow-[0_12px_36px_#18140e0f]">
          <div className="flex aspect-[16/9] items-end bg-gradient-to-br from-[#ebe1d1] via-[#d8dfc9] to-[#8fa78f] p-5">
            <span className="rounded-full border border-[#17141133] bg-[#fffcf6e6] px-3 py-1 text-xs font-bold">{statusLabels[trip.status]}</span>
          </div>
          <div className="p-5">
            <p className="mb-1 text-xs tracking-[0.16em] text-[#657168]">{trip.destination} · {trip.duration}</p>
            <h2 className="mb-5 text-xl font-bold">{trip.title}</h2>
            <Link href={`/trips/${trip.id}`} className="inline-flex rounded-full border-2 border-[#171411] px-5 py-2 text-sm font-bold">
              {trip.status === "ready" || trip.status === "ready_with_warnings" ? "화첩 열기" : "진행 상황 보기"}
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
