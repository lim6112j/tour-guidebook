"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { INTERESTS, TRANSPORT_MODES, type Interest, type TransportMode } from "@/lib/trips/types";

const transportLabels: Record<TransportMode, string> = {
  public: "대중교통",
  car: "렌터카",
  mixed: "혼합",
  unspecified: "상관없음",
};

export function TripCreateForm() {
  const router = useRouter();
  const [destination, setDestination] = useState("");
  const [requestText, setRequestText] = useState("");
  const [duration, setDuration] = useState("3박 4일");
  const [travelers, setTravelers] = useState(2);
  const [budgetKrw, setBudgetKrw] = useState("");
  const [transport, setTransport] = useState<TransportMode>("public");
  const [interests, setInterests] = useState<Interest[]>(["온천"]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function toggleInterest(interest: Interest) {
    setInterests((current) =>
      current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest],
    );
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!destination.trim()) {
      setError("목적지를 입력해 주세요.");
      return;
    }
    if (interests.length === 0) {
      setError("관심사를 하나 이상 선택해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: {
            destination: destination.trim(),
            requestText: requestText.trim(),
            duration: duration.trim(),
            travelers,
            budgetKrw: budgetKrw ? Number(budgetKrw) : undefined,
            transport,
            interests,
          },
        }),
      });
      const body = (await response.json()) as { tripId?: string; error?: string };
      if (!response.ok || !body.tripId) {
        setError(body.error ?? "여행 화첩을 만들지 못했습니다.");
        return;
      }
      router.push(`/trips/${body.tripId}`);
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 rounded-3xl border-2 border-[#171411] bg-[#fffcf6] p-6 shadow-[0_18px_54px_#18140e14] md:p-8">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold" htmlFor="destination">
          목적지
          <input id="destination" value={destination} onChange={(event) => setDestination(event.target.value)} className="rounded-xl border-2 border-[#17141133] bg-white px-4 py-3 text-base font-normal outline-none focus:border-[#171411]" placeholder="예: 규슈, 후쿠오카, 벳푸" />
        </label>
        <label className="grid gap-2 text-sm font-bold" htmlFor="duration">
          기간
          <input id="duration" value={duration} onChange={(event) => setDuration(event.target.value)} className="rounded-xl border-2 border-[#17141133] bg-white px-4 py-3 text-base font-normal outline-none focus:border-[#171411]" />
        </label>
      </div>

      <label className="grid gap-2 text-sm font-bold" htmlFor="requestText">
        자연어 요청
        <textarea id="requestText" value={requestText} onChange={(event) => setRequestText(event.target.value)} rows={4} maxLength={2000} className="rounded-xl border-2 border-[#17141133] bg-white px-4 py-3 text-base font-normal outline-none focus:border-[#171411]" placeholder="조용한 온천과 현지 음식 위주로, 부부 여행이에요" />
      </label>

      <div className="grid gap-4 md:grid-cols-3">
        <label className="grid gap-2 text-sm font-bold" htmlFor="travelers">
          여행 인원
          <input id="travelers" type="number" min={1} max={20} value={travelers} onChange={(event) => setTravelers(Number(event.target.value))} className="rounded-xl border-2 border-[#17141133] bg-white px-4 py-3 text-base font-normal" />
        </label>
        <label className="grid gap-2 text-sm font-bold" htmlFor="budget">
          예산 (KRW)
          <input id="budget" type="number" min={0} value={budgetKrw} onChange={(event) => setBudgetKrw(event.target.value)} className="rounded-xl border-2 border-[#17141133] bg-white px-4 py-3 text-base font-normal" placeholder="800000" />
        </label>
        <label className="grid gap-2 text-sm font-bold" htmlFor="transport">
          이동수단
          <select id="transport" value={transport} onChange={(event) => setTransport(event.target.value as TransportMode)} className="rounded-xl border-2 border-[#17141133] bg-white px-4 py-3 text-base font-normal">
            {TRANSPORT_MODES.map((mode) => <option key={mode} value={mode}>{transportLabels[mode]}</option>)}
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-bold">관심사</legend>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((interest) => (
            <button key={interest} type="button" aria-pressed={interests.includes(interest)} onClick={() => toggleInterest(interest)} className={`rounded-full border-2 px-4 py-2 text-sm font-bold transition ${interests.includes(interest) ? "border-[#171411] bg-[#171411] text-[#fffcf6]" : "border-[#17141133] bg-[#f5ecde] text-[#171411]"}`}>
              {interest}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="rounded-2xl bg-[#ebe1d1] p-4 text-sm leading-relaxed text-[#171411b8]">
        베타 기간에는 사용자당 동시 1개, 하루 3회, 추정 API 비용 $10까지 생성할 수 있습니다. 생성 전 예상 비용을 확인해 주세요.
      </div>
      {error ? <p role="alert" className="rounded-xl border border-[#9a3020] bg-[#fff4f1] p-3 text-sm text-[#9a3020]">{error}</p> : null}
      <button disabled={submitting} className="rounded-full border-2 border-[#171411] bg-[#355c46] px-6 py-3 font-bold text-white disabled:opacity-50" type="submit">
        {submitting ? "만드는 중..." : "화첩 만들기"}
      </button>
    </form>
  );
}
