import Link from "next/link";
import { TripCreateForm } from "@/components/trips/trip-create-form";

export default function NewTripPage() {
  return (
    <main className="min-h-screen bg-[#f7f1e3] px-5 py-8 text-[#171411] md:px-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex items-center justify-between border-b border-[#17141129] pb-5">
          <Link href="/trips" className="text-lg font-bold tracking-[0.12em]">여행화첩</Link>
          <Link href="/trips" className="text-sm underline">내 여행</Link>
        </header>
        <div className="mb-8">
          <p className="mb-2 text-xs tracking-[0.24em] text-[#17141180]">NEW TRAVEL SCROLL</p>
          <h1 className="text-4xl font-bold">어디로 떠나볼까요?</h1>
          <p className="mt-3 text-[#657168]">목적지와 여행 스타일을 알려주시면 조사부터 장면 그림까지 진행합니다.</p>
        </div>
        <TripCreateForm />
      </div>
    </main>
  );
}
