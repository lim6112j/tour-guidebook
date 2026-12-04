import Link from "next/link";
import { getCurrentUserId } from "@/lib/auth/session";
import { listUserTrips } from "@/lib/trips/service";
import { TripLibrary } from "@/components/trips/trip-library";

export default async function TripsPage() {
  const userId = await getCurrentUserId();
  const trips = userId ? await listUserTrips(userId) : [];

  return (
    <main className="min-h-screen bg-[#f7f1e3] px-5 py-8 text-[#171411] md:px-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-[#17141129] pb-5">
          <Link href="/" className="text-lg font-bold tracking-[0.12em]">여행화첩</Link>
          <Link href="/trips/new" className="rounded-full border-2 border-[#171411] bg-[#355c46] px-5 py-2 text-sm font-bold text-white">새 화첩 만들기</Link>
        </header>
        <div className="mb-8">
          <p className="mb-2 text-xs tracking-[0.24em] text-[#17141180]">MY TRAVEL SCROLLS</p>
          <h1 className="text-4xl font-bold">내 여행</h1>
        </div>
        <TripLibrary trips={trips} />
      </div>
    </main>
  );
}
