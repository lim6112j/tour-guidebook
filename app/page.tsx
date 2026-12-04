import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4efe4] px-6 text-[#28352b]">
      <div className="max-w-2xl text-center">
        <p className="mb-4 text-sm tracking-[0.3em]">AI TRAVEL SCROLL</p>
        <h1 className="mb-6 text-4xl font-bold leading-tight md:text-6xl">여행을 화첩으로 펼쳐보세요</h1>
        <p className="mb-10 text-lg leading-relaxed text-[#5d695f]">
          조사된 먹거리와 숙소, 온천을 움직이는 장면 속에서 만나보세요.
        </p>
        <div className="flex justify-center gap-3">
          <Link className="rounded-full bg-[#355c46] px-6 py-3 text-white" href="/login">
            구글로 시작
          </Link>
          <Link className="rounded-full border border-[#355c46] px-6 py-3" href="/trips/new">
            여행 만들기
          </Link>
        </div>
      </div>
    </main>
  );
}
