import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUserId } from "@/lib/auth/session";
import { getJobForOwner, getTripEntryForOwner } from "@/lib/trips/service";
import { NotFoundError } from "@/lib/trips/errors";
import { GenerationProgress } from "@/components/trips/generation-progress";
import { TravelScroll } from "@/components/viewer/travel-scroll";

type PageProps = {
  params: Promise<{ tripId: string }>;
  searchParams: Promise<{ version?: string; job?: string }>;
};

export default async function TripPage({ params, searchParams }: PageProps) {
  const userId = await getCurrentUserId();
  if (!userId) notFound();
  const { tripId } = await params;
  const query = await searchParams;
  let entry;
  try {
    entry = await getTripEntryForOwner(userId, tripId, query.version);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  if (!entry) notFound();

  if (query.job) {
    const job = await getJobForOwner(userId, query.job);
    if (job.tripId !== tripId) notFound();
    entry = { ...entry, job };
  }

  if (entry.details && !query.job) {
    return <TravelScroll trip={entry.details} />;
  }

  if (!entry.job) notFound();
  return (
    <main className="min-h-screen bg-[#f7f1e3] px-5 py-10 text-[#171411] md:px-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex items-center justify-between border-b border-[#17141129] pb-5">
          <Link href="/trips" className="text-lg font-bold tracking-[0.12em]">여행화첩</Link>
          <Link href="/trips" className="text-sm underline">내 여행</Link>
        </header>
        <GenerationProgress tripId={tripId} initialJob={entry.job} />
      </div>
    </main>
  );
}
