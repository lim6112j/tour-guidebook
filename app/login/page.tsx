"use client";

import { signIn } from "next-auth/react";
import Link from "next/link";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4efe4] px-6">
      <div className="w-full max-w-md rounded-3xl bg-white/80 p-8 text-center shadow-sm">
        <p className="mb-3 text-sm tracking-[0.3em] text-[#6b7a6e]">여행화첩</p>
        <h1 className="mb-3 text-3xl font-bold text-[#28352b]">나만의 여행을 저장하세요</h1>
        <p className="mb-8 text-[#657168]">구글 계정으로 로그인하면 만든 화첩을 다시 열 수 있습니다.</p>
        <button
          className="w-full rounded-full bg-[#355c46] px-6 py-3 font-medium text-white"
          onClick={() => signIn("google", { callbackUrl: "/trips" })}
        >
          구글로 계속하기
        </button>
        <Link className="mt-6 inline-block text-sm text-[#657168] underline" href="/">
          처음으로
        </Link>
      </div>
    </main>
  );
}
