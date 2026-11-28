import Link from "next/link";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";

interface ServiceCardProps {
  href: string;
  badge: string;
  badgeTone: "free" | "premium";
  title: string;
  description: string;
  cta: string;
  icon: "score" | "naming" | "family";
  /** 프리미엄 카드 전용 — 주 CTA 옆에 놓는 보조 버튼(상품 소개 페이지 등). 없으면 렌더링하지 않는다. */
  secondaryHref?: string;
  secondaryCta?: string;
  /** CLAUDE.md 0.7 — 가족 조화 작명 카드를 두 서비스 아래 한 행 전체로 강조 배치할 때 쓴다. */
  fullWidth?: boolean;
}

function ServiceIcon({ icon, badgeTone }: { icon: "score" | "naming" | "family"; badgeTone: "free" | "premium" }) {
  return (
    <span
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-control ${
        badgeTone === "premium" ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-600"
      }`}
    >
      {icon === "score" && (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
          <path d="M8 12.5 10.5 15 16 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {icon === "naming" && (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.5 14 9l5.5 1-4 4 1 5.5-4.5-2.8-4.5 2.8 1-5.5-4-4L9 9z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {icon === "family" && (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="2.6" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="16" cy="8" r="2.6" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4 19c0-3 1.8-5 4-5s4 2 4 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M12 19c0-3 1.8-5 4-5s4 2 4 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

// design.md 6.1 — 랜딩 세 서비스 카드(무료 점수·프리미엄 작명·가족 조화 작명). 브랜드 컬러(--brand-600)는
// 공통으로 쓰되, "무료"/"프리미엄"
// 배지·아이콘 톤만으로 구분한다(과한 색 대비 지양, 기존 팔레트 재사용). 첫 진입 화면의 핵심 CTA라
// 다른 핵심 카드(입력 폼 등)와 동일하게 상단 액센트 바를 두어 무게감을 준다.
// 프리미엄 카드는 CTA가 둘(작명 시작하기 + 상품 안내)이라 카드 전체를 <Link>로 감쌀 수 없다
// (앵커 중첩은 유효하지 않은 HTML) — 대신 카드는 <div>로 두고 각 CTA를 독립된 <Link>로 둔다.
function ServiceCard({
  href,
  badge,
  badgeTone,
  title,
  description,
  cta,
  icon,
  secondaryHref,
  secondaryCta,
  fullWidth,
}: ServiceCardProps) {
  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-card border bg-surface p-6 shadow-[var(--shadow-card)] transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-elevated)] sm:p-8 ${
        badgeTone === "premium" ? "border-brand-600" : "border-border"
      } ${fullWidth ? "sm:col-span-2" : ""}`}
    >
      {/* design.md 1.3.1/4장 — 프리미엄 카드는 골드 헤어라인으로 재질 구분(색 대결이 아니라 재질 구분). */}
      <div
        className={`absolute inset-x-0 top-0 h-[3px] ${
          badgeTone === "premium"
            ? "bg-gradient-to-r from-[var(--gold-deep)] via-[var(--gold)] to-[var(--gold-deep)]"
            : "bg-gradient-to-r from-brand-400 to-brand-600"
        }`}
      />

      <div className="flex items-start justify-between">
        <ServiceIcon icon={icon} badgeTone={badgeTone} />
        <span
          className={`rounded-pill px-2.5 py-1 text-[11px] font-semibold ${
            badgeTone === "premium" ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-800"
          }`}
        >
          {badge}
        </span>
      </div>

      <h2 className="mt-5 text-[20px] font-bold text-text-primary">{title}</h2>
      <p className="mt-2.5 flex-1 text-[13px] leading-6 text-text-secondary">{description}</p>

      <div className="mt-6 flex flex-wrap items-center gap-2.5">
        <Link
          href={href}
          className={`flex min-h-11 w-fit items-center gap-1.5 rounded-control px-4 text-[14px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
            badgeTone === "premium"
              ? "bg-gradient-to-r from-brand-400 to-brand-600 text-white shadow-[var(--shadow-brand-glow)] hover:brightness-105"
              : "bg-brand-50 text-brand-800 hover:bg-brand-100"
          }`}
        >
          {cta}
          <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
            →
          </span>
        </Link>

        {/* design.md 6.1 확장 — 프리미엄 카드 전용 보조 CTA. 주 버튼과 구분되도록 채워진 필 대신
            테두리만 있는 아웃라인 스타일을 쓴다("디자인은 약간 다르게"). */}
        {secondaryHref && secondaryCta && (
          <Link
            href={secondaryHref}
            className="flex min-h-11 w-fit items-center gap-1 rounded-control border border-brand-600 px-4 text-[14px] font-semibold text-brand-600 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
          >
            {secondaryCta}
          </Link>
        )}
      </div>
    </div>
  );
}

// design.md 3.9 — 서비스 카드 섹션은 브랜드 컬러 radial 글로우 배경 위에 배치해 랜딩의
// 컬러 블로킹 리듬을 만든다(평면 단색 블록이 아니라 3.6 앰비언트 글로우 방식의 확장).
export default function ServiceCards() {
  return (
    <section id="services" className="relative scroll-mt-20 overflow-hidden py-16 sm:py-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 55% at 20% 15%, color-mix(in srgb, var(--brand-600) 8%, transparent), transparent 72%), radial-gradient(50% 50% at 85% 85%, color-mix(in srgb, var(--gold) 8%, transparent), transparent 74%)",
        }}
      />
      <div className="mx-auto w-full max-w-3xl px-6 text-center sm:text-left">
        <p className="flex items-center justify-center gap-2 text-[12.5px] font-bold tracking-wide text-brand-600 sm:justify-start">
          <span aria-hidden="true" className="h-[2px] w-[18px] bg-brand-600" />
          서비스 선택
        </p>
        <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight text-text-primary sm:text-[36px]">
          지금 필요한 만큼만 시작하세요
        </h2>
      </div>
      <div className="mx-auto mt-8 grid w-full max-w-3xl grid-cols-1 gap-5 px-6 sm:grid-cols-2">
        <ServiceCard
          href="/score"
          badge="무료"
          badgeTone="free"
          icon="score"
          title="무료 이름 점수 확인"
          description="이미 지어진 이름의 한자를 입력하면, 발음오행·수리사격·자원오행·음양 배열을 계산해 점수와 근거를 바로 알려드립니다."
          cta="점수 확인하기"
        />
        <ServiceCard
          href="/naming"
          badge="프리미엄"
          badgeTone="premium"
          icon="naming"
          title="AI 사주풀이 작명"
          description="생년월일시로 사주를 분석해 용신을 도출하고, 조건에 맞는 이름 후보와 전문가 수준의 상세 해설 리포트를 받아보세요."
          cta="작명 시작하기"
          secondaryHref="/naming/about"
          secondaryCta="상품 안내"
        />
        {FAMILY_NAMING_ENABLED && (
        <ServiceCard
          href="/family-naming"
          badge="프리미엄"
          badgeTone="premium"
          icon="family"
          title="가족 조화 프리미엄 작명"
          description="자녀뿐 아니라 아빠·엄마의 사주까지 함께 분석해, 가족 전체의 오행 균형이 조화를 이루는 이름을 추천해 드립니다."
          cta="가족 조화 프리미엄 작명 시작하기"
          secondaryHref="/family-naming/about"
          secondaryCta="상품 안내"
          fullWidth
        />
        )}
      </div>
    </section>
  );
}
