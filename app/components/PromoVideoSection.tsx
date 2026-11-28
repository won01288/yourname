"use client";

import { useRef, useState } from "react";

// design.md 3.9 — 랜딩 히어로 바로 아래 홍보영상 섹션(2026.11.28).
// 소리가 있는 영상이라 자동재생하지 않고 클릭해서 재생한다. preload="none"이라 재생 버튼을
// 누르기 전에는 포스터(약 26KB)만 받고 영상(약 4.8MB)은 받지 않는다.
// 파일은 public/videos/에 그대로 둔다(가장 간단한 호스팅). 원본은 저장소 밖
// yourname_기타/yourname_promo_final.mp4이고, ffmpeg(H.264 CRF 26, AAC 128k, faststart)로 다시 인코딩했다.
export default function PromoVideoSection() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  function handlePlay() {
    setStarted(true);
    void videoRef.current?.play();
  }

  return (
    <section className="mx-auto w-full max-w-3xl px-6 pb-16 sm:pb-24">
      <p className="flex items-center justify-center gap-2 text-caption font-bold tracking-wide text-brand-600 sm:justify-start">
        <span aria-hidden="true" className="h-[2px] w-[18px] bg-brand-600" />
        1분 만에 보는 유어네임
      </p>

      <div className="relative mt-4 aspect-video overflow-hidden rounded-card border border-border bg-black shadow-[var(--shadow-elevated)]">
        <video
          ref={videoRef}
          className="h-full w-full"
          src="/videos/yourname-promo.mp4"
          poster="/videos/yourname-promo-poster.webp"
          preload="none"
          playsInline
          controls={started}
        />
        {!started && (
          <button
            type="button"
            onClick={handlePlay}
            aria-label="유어네임 소개 영상 재생"
            className="group absolute inset-0 flex items-center justify-center bg-black/25 transition-colors hover:bg-black/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-400)]"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-[var(--shadow-elevated)] transition-transform group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100 sm:h-20 sm:w-20">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="ml-1 h-7 w-7 sm:h-8 sm:w-8" fill="currentColor">
                <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
              </svg>
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
