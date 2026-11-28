import Link from "next/link";
import PageHero from "./PageHero";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";

// design.md 2장/3.9 — 키네틱 타이포그래피는 랜딩 히어로 진입 애니메이션에만. Hero.tsx(구 카피)는
// 유료 /naming 전용 소개로 이동했고, 이 컴포넌트는 세 서비스(무료 이름 점수 확인·AI 사주풀이 작명·
// 가족 조화 프리미엄 작명)를 아우르는 중립 카피를 쓴다.
// 2026.11.28 — 히어로 카피를 "이름을, 추측하지 않습니다"(결정적 계산 vs LLM 추측 대비)에서
// "내 아이를 위한, 평생 불릴 이름"(사용자 가치 중심)으로 교체했다. 계산/AI 경계 이야기는 아래
// TrustSection이 "정통 작명법 → AI가 이야기로 더한다" 흐름으로 맡는다.
// 2026.8.17 — CTA를 2개(무료 점수 + 서비스 목록 앵커)에서 세 서비스 직행 버튼 3개로 교체했다:
// 헤더의 서비스별 링크를 뺀 뒤(2026.8.16) 첫 화면만으로도 세 서비스를 모두 고를 수 있어야 한다는
// 요청에 따른 것이다.
export default function LandingHero() {
  return (
    <PageHero
      variant="landing"
      eyebrow="정통 사주 기반 작명 서비스"
      title={
        <>
          {/* 2026.11.28 — "이름을, 추측하지 않습니다"(AI/코드 대비를 앞세운 방어적 카피)에서 사용자가
              얻는 가치를 먼저 말하는 감성 카피로 교체(사용자 결정). 한 줄 한글 8자 이내로 맞춰 360px
              모바일에서도 두 줄로 떨어진다. */}
          내 아이를 위한,
          <br />
          <span className="text-brand-600">평생 불릴 이름</span>
        </>
      }
      description={
        <>
          태어난 날과 시간으로 사주를 풀고,
          <br />
          부족한 기운을 채워줄 이름을 찾아드려요.
        </>
      }
      cta={
        <>
          {/* 헤더에서 서비스별 직행 링크를 뺀 대신(2026.8.16), 히어로가 세 서비스(무료 이름 점수
              확인/AI 사주풀이 작명/가족 조화 프리미엄 작명) 전부를 첫 화면에서 바로 선택할 수 있게
              직행 버튼 3개를 나란히 둔다 — 아래 ServiceCards(#services)와 서비스명·순서를 통일. */}
          <Link
            href="/score"
            className="flex min-h-12 items-center rounded-pill border border-border px-7 text-body-lg font-semibold text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
          >
            무료 이름 점수 확인
          </Link>
          {/* 2026.11.28 — 주력 상품인 AI 사주풀이 작명을 브랜드 컬러로 강조하고, 무료 점수 확인은
              아웃라인 보조 버튼으로 바꿨다(사용자 요청). */}
          <Link
            href="/naming"
            className="flex min-h-12 items-center gap-1.5 rounded-pill bg-brand-600 px-7 text-body-lg font-semibold text-white shadow-[var(--shadow-card)] transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
          >
            스마트 작명 시작하기
            <span aria-hidden="true">→</span>
          </Link>
          {FAMILY_NAMING_ENABLED && (
          <Link
            href="/family-naming"
            className="flex min-h-12 items-center gap-1.5 rounded-pill border border-border px-7 text-body-lg font-semibold text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)]"
          >
            가족 조화 프리미엄 작명
            <span aria-hidden="true">→</span>
          </Link>
          )}
        </>
      }
    />
  );
}
