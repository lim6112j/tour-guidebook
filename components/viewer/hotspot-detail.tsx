"use client";

import type { Hotspot } from "@/lib/trips/types";
import { Modal } from "@/components/ui/modal";

export function HotspotDetail({ hotspot, onClose }: { hotspot: Hotspot; onClose: () => void }) {
  const primary = hotspot.images[0];
  return (
    <Modal label={hotspot.name} onClose={onClose} panelClassName="max-h-full w-full max-w-3xl overflow-auto rounded-3xl border-2 border-[#171411] bg-[#fffcf6] p-5 shadow-[0_28px_60px_#1714113d] md:p-7">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs tracking-[0.18em] text-[#657168]">PLACE IN THIS SCENE</p>
            <h2 className="text-2xl font-bold md:text-3xl">{hotspot.name}</h2>
            {hotspot.nameJa ? <p className="text-sm text-[#657168]">{hotspot.nameJa}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="핫스팟 닫기" className="grid h-10 w-10 flex-none place-items-center rounded-full border-2 border-[#171411] text-xl">×</button>
        </div>
        <div className="grid gap-5 md:grid-cols-[1.1fr_1fr]">
          <div>
            <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-[#17141133] bg-[#ebe1d1]">
              {primary ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={primary.thumbnailUrl} alt={`${hotspot.name} 사진 1`} className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center text-sm text-[#657168]">이미지가 없습니다</div>
              )}
            </div>
            {hotspot.images.length > 1 ? (
              <div className="mt-2 grid grid-cols-4 gap-2">
                {hotspot.images.map((image, index) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={image.id} src={image.thumbnailUrl} alt={`${hotspot.name} 썸네일 ${index + 1}`} className="aspect-square w-full rounded-lg border border-[#17141133] object-cover" />
                ))}
              </div>
            ) : null}
            {hotspot.images.length > 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-[#17141180]">
                검색 이미지의 재사용 권한은 제공처 정책을 확인해 주세요. 제공: {hotspot.images.map((image) => image.attribution ?? image.sourceName).join(", ")}
              </p>
            ) : null}
          </div>
          <div className="text-sm leading-relaxed">
            <p className="mb-4 text-[#354239]">{hotspot.description}</p>
            {hotspot.address ? <p className="mb-2"><strong>주소</strong> · {hotspot.address}</p> : null}
            {hotspot.estimatedCost ? <p className="mb-2"><strong>예상 비용</strong> · {hotspot.estimatedCost}</p> : null}
            {hotspot.duration ? <p className="mb-2"><strong>소요 시간</strong> · {hotspot.duration}</p> : null}
            <div className="mt-5 flex flex-wrap gap-2">
              {primary ? <a href={primary.sourcePageUrl} target="_blank" rel="noreferrer" className="rounded-full border-2 border-[#171411] px-4 py-2 font-bold">원문 출처</a> : null}
              {hotspot.mapUrl ? <a href={hotspot.mapUrl} target="_blank" rel="noreferrer" className="rounded-full border-2 border-[#17141133] px-4 py-2 font-bold">지도 보기</a> : null}
            </div>
            {hotspot.sources.length > 0 ? (
              <div className="mt-5 border-t border-[#1714111f] pt-4">
                <p className="mb-2 text-xs font-bold tracking-[0.12em] text-[#657168]">연구 출처</p>
                <ul className="grid gap-1">
                  {hotspot.sources.map((source, index) => (
                    <li key={source.id}>
                      <a href={source.url} target="_blank" rel="noreferrer" className="text-xs underline">
                        {hotspot.sources.length === 1 ? "연구 출처" : `연구 출처 ${index + 1}`} · {source.title}
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-[#17141180]">조사 시각: {new Date(hotspot.sources[0].checkedAt).toLocaleString("ko-KR")}</p>
              </div>
            ) : null}
          </div>
        </div>
    </Modal>
  );
}
