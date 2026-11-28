import type { ReactNode } from "react";
import AmbientBackdrop from "./AmbientBackdrop";

interface PageHeroProps {
  eyebrow: string;
  title: ReactNode;
  description: ReactNode;
  /**
   * design.md 2장 — 키네틱 타이포그래피(진입 애니메이션)와 40~124px 대형 타이틀은 랜딩 히어로에만
   * 쓰고, 결과 리포트·폼 같은 실사용 화면(=/naming, /score)에는 쓰지 않는다. "landing"만 애니메이션과
   * 대형 타이틀·좌측 정렬 레이아웃·CTA·도장 그래픽을 켜고, 기본값 "page"는 서브페이지 H1(28px)로
   * 중앙 정렬 정적 렌더링한다.
   */
  variant?: "landing" | "page";
  /** variant="landing" 전용 — 히어로 안에 바로 두는 CTA 버튼 행. */
  cta?: ReactNode;
}

// design.md 2장/3.6/3.9 — 랜딩·유료·무료 세 페이지가 앰비언트 배경은 공유하되, 키네틱 타이포그래피와
// 초대형 스케일·좌측 정렬·도장/한자 모티프는 variant="landing"에서만 켠다(8.3 — 셋 이상에서 필요해
// 추출한 공유 마크업). 2026.8.8 — 시안 대비 어긋난 부분(중앙 정렬·타이틀 그라디언트 일괄 적용·CTA
// 부재·도장 그래픽 부재)을 시안 그대로 복원했다.
// 오행 5색 조약돌 — design.md 1.4 예외 조항(오행 순환을 상징하는 배경 장식)의 연장. 상생 순서
// (木→火→土→金→水)로 놓고, 오행색을 배경색과 섞어 파스텔 톤으로 낮춰 장식이 데이터처럼 보이지
// 않게 한다. 각 조약돌이 엇갈린 박자로 살짝 떠다니는 정도의 모션만 둔다.
const PEBBLES = [
  { color: "var(--element-wood)", size: 22, x: 0, y: 18, delay: "0s" },
  { color: "var(--element-fire)", size: 16, x: 26, y: 4, delay: "-1s" },
  { color: "var(--element-earth)", size: 26, x: 46, y: 22, delay: "-2s" },
  { color: "var(--element-metal)", size: 14, x: 76, y: 8, delay: "-3s" },
  { color: "var(--element-water)", size: 20, x: 92, y: 26, delay: "-4s" },
];

function ElementPebbles() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute right-5 top-5 h-[52px] w-[112px] sm:right-[9%] sm:top-14 sm:scale-125"
    >
      {PEBBLES.map((p) => (
        <span
          key={p.color}
          className="animate-pebble absolute rounded-full"
          style={{
            left: p.x,
            top: p.y,
            width: p.size,
            height: p.size,
            animationDelay: p.delay,
            // 흰색과 섞어 파스텔로 — 배경(--bg-page)과 섞으면 다크 모드에서 탁해진다.
            background: `color-mix(in srgb, ${p.color} 68%, #ffffff)`,
            opacity: 0.85,
            boxShadow: "inset 0 -2px 0 color-mix(in srgb, var(--text-primary) 10%, transparent)",
          }}
        />
      ))}
    </div>
  );
}

export default function PageHero({ eyebrow, title, description, variant = "page", cta }: PageHeroProps) {
  const isLanding = variant === "landing";
  const kinetic = isLanding ? "animate-hero-in" : "";

  return (
    <section
      className={`relative overflow-hidden px-6 pt-16 pb-10 sm:pt-24 ${isLanding ? "pb-20 text-left sm:pb-28" : "text-center"}`}
    >
      <AmbientBackdrop compact={!isLanding} soft={isLanding} />
      {/* design.md 3.9 (2026.11.28 개편) — 랜딩을 "차분하고 귀여운" 인상으로 바꾸면서, 초대형 名
          워터마크와 회전하는 오행 별자리(모바일에서 제목·설명을 가로지름)를 걷어냈다. 대신 오행 5색
          조약돌을 히어로 우측 상단 빈 공간에만 작게 두고(제목과 겹치지 않음), 낙관은 더 작고 둥글게
          다듬어 데스크톱에서만 보인다. 색 토큰은 그대로다. */}
      {isLanding && (
        <>
          <ElementPebbles />
          <svg
            aria-hidden="true"
            viewBox="0 0 200 200"
            className="pointer-events-none absolute bottom-8 right-[6%] hidden w-[clamp(110px,12vw,150px)] opacity-70 sm:block"
          >
            <g transform="rotate(-8 100 100)">
              <rect x="18" y="18" width="164" height="164" rx="40" fill="none" stroke="var(--brand-600)" strokeWidth="5" />
              <text x="100" y="124" textAnchor="middle" fontSize="70" fontWeight="700" fill="var(--brand-600)">
                名
              </text>
            </g>
          </svg>
        </>
      )}
      <div className={`relative mx-auto w-full ${isLanding ? "max-w-3xl" : "max-w-2xl"}`}>
        <p
          className={`${kinetic} inline-flex items-center gap-2 text-body-sm font-semibold tracking-wide text-brand-600`}
          style={isLanding ? { animationDelay: "0ms" } : undefined}
        >
          {isLanding && (
            <span
              aria-hidden="true"
              className="flex h-[18px] w-[18px] shrink-0 -rotate-6 items-center justify-center rounded-[5px] border-2 border-brand-600 text-[10px] font-bold"
            >
              印
            </span>
          )}
          {eyebrow}
        </p>
        {/* 2026.8.17 — variant="page"는 landing과 같은 leading-[1.08]/tracking-tight를 그대로
            물려받고 있었는데, 이 값은 클램프된 초대형(최대 124px) 타이틀에 맞춘 값이라 28px 두 줄
            제목에 적용하면 줄 간격이 지나치게 좁아 보인다("행간" 문제). variant별로 완전히 분리해
            page 쪽은 더 여유 있는 행간·자간·상단 여백을 쓴다. */}
        <h1
          className={`${kinetic} font-extrabold text-text-primary ${
            isLanding
              ? "mt-4 text-[clamp(34px,6vw,56px)] leading-[1.22] tracking-[-0.02em]"
              : "mt-5 text-display-sm leading-[1.35] tracking-[-0.01em] sm:text-display"
          }`}
          style={isLanding ? { animationDelay: "80ms" } : undefined}
        >
          {title}
        </h1>
        <p
          className={`${kinetic} text-text-secondary ${
            isLanding
              ? "mt-6 max-w-xl text-body-lg leading-8 sm:text-lead"
              : "mx-auto mt-4 max-w-xl text-balance text-body-lg leading-[1.85] sm:text-title-sm"
          }`}
          style={isLanding ? { animationDelay: "160ms" } : undefined}
        >
          {description}
        </p>
        {isLanding && cta && (
          <div className={`${kinetic} mt-9 flex flex-wrap items-center gap-3`} style={{ animationDelay: "220ms" }}>
            {cta}
          </div>
        )}
      </div>
    </section>
  );
}
