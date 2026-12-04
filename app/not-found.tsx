import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f1e3] px-6 text-center text-[#171411]">
      <div>
        <p className="mb-3 text-sm tracking-[0.24em] text-[#657168]">404</p>
        <h1 className="mb-4 text-4xl font-bold">페이지를 찾을 수 없어요</h1>
        <p className="mb-8 text-[#657168]">주소가 바뀌었거나 접근할 수 없는 화첩입니다.</p>
        <Link href="/trips" className="rounded-full border-2 border-[#171411] bg-[#355c46] px-6 py-3 font-bold text-white">내 여행으로</Link>
      </div>
    </main>
  );
}
