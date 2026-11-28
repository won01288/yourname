import type { Metadata } from "next";
import Link from "next/link";
import PageHero from "@/app/components/PageHero";
import LegalNotice from "@/app/components/LegalNotice";
import ElementBadge from "@/app/components/ElementBadge";
import ManseryeokTable from "@/app/components/ManseryeokTable";
import SajuReportCard from "@/app/components/SajuReportCard";
import SajuStoryCard from "@/app/components/SajuStoryCard";
import ComparisonSection from "@/app/components/premium-about/ComparisonSection";
import FeatureSection from "@/app/components/premium-about/FeatureSection";
import ScreenFrame from "@/app/components/premium-about/ScreenFrame";
import CandidateShowcase from "@/app/components/premium-about/CandidateShowcase";
import NamingPricingSection from "@/app/components/premium-about/NamingPricingSection";
import HowItWorksSection from "@/app/components/HowItWorksSection";
import { getNamingUnitPrice } from "@/lib/db-payment";
import {
  SAMPLE_BIRTH_LINE,
  SAMPLE_ELEMENT_DISTRIBUTION,
  SAMPLE_MANSERYEOK,
  SAMPLE_REPORT,
  SAMPLE_SAJU,
  SAMPLE_SURNAME,
  SAMPLE_YONGSIN,
} from "@/app/components/premium-about/sample-data";

export const metadata: Metadata = {
  title: "스마트 작명 상품 안내 | 유어네임",
  description: "이름 추천은 무료로 둘러보고, 마음에 드는 이름만 골라 상세 레포트를 받는 스마트 작명 — 실제 레포트 샘플로 확인하세요.",
};

// 프리미엄 작명 소개 페이지 — 계산 로직 없이 실제 서비스가 만들어내는 리포트 한 건(김(金)씨 샘플,
// app/components/premium-about/sample-data.ts)을 5개의 독립된 제품 소개 섹션으로 나눠 보여준다.
// 처음엔 실제 결과 화면을 그대로 이어붙였는데, "실제 화면 그대로라 상품 소개처럼 안 보인다"는
// 피드백에 따라 각 부분을 FeatureSection(제목+설명)으로 분리하고, 실제 화면 조각은 ScreenFrame으로
// 감싸 "이건 미리보기다"라는 것을 시각적으로 구분했다. ServiceCards.tsx의 "상품 안내" 버튼이 이
// 페이지로 연결된다.
export default async function PremiumAboutPage() {
  // 2026.11.28 — 0.8(Phase 23) 이후 가격은 3/5/10 세트가(price_tier)가 아니라 이름당 정액이다.
  const unitPrice = await getNamingUnitPrice();

  return (
    <main className="flex flex-1 flex-col pb-20">
      <PageHero
        eyebrow="스마트 작명 상품 안내"
        title={
          <>
            감으로 짓지 않습니다,
            <br /> 계산과 근거로 짓습니다
          </>
        }
        description={
          <>
            이름은 무료로 먼저 둘러보고,
            <br /> 마음에 드는 이름만 골라 레포트를 받으세요.
          </>
        }
      />

      <HowItWorksSection />

      <ComparisonSection />

      <section className="mx-auto w-full max-w-2xl px-6 text-center">
        <h2 className="text-title font-bold text-text-primary">실제 레포트 미리보기</h2>
        <p className="mt-2 text-body-sm leading-6 text-text-secondary">
          김(金)씨 · 1993년 8월 23일 양력 08시 40분생 예시
        </p>
      </section>

      <FeatureSection
        index="01"
        title="입력하는 순간, 사주가 세워집니다"
        description="진태양시·절기까지 반영한 만세력으로 오행 분포, 신강·신약, 용신을 정확하게 계산합니다."
      >
        <ScreenFrame>
          <p className="text-title font-bold text-text-primary">
            {SAMPLE_SURNAME.hangul}(<span className="text-brand-600">{SAMPLE_SURNAME.hanja}</span>)씨 사주 작명 리포트
          </p>
          <p className="mt-1 text-body-sm text-text-secondary">
            일간 {SAMPLE_SAJU.day.stem} 기준 분석 · {SAMPLE_BIRTH_LINE}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="rounded-pill bg-brand-50 px-2.5 py-1 text-caption font-medium text-brand-800">
              {SAMPLE_YONGSIN.strength}
            </span>
            <span className="text-caption text-text-secondary">용신</span>
            {SAMPLE_YONGSIN.yongsin.map((el) => (
              <ElementBadge key={el} element={el} compact />
            ))}
          </div>
          <p className="mt-4 text-body-sm leading-6 text-text-primary">{SAMPLE_REPORT.summary}</p>
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="02"
        title="전통 만세력 표 그대로"
        description="네 기둥의 십신, 지장간, 공망까지 한 화면에서 확인할 수 있습니다."
        tone="muted"
      >
        <ScreenFrame>
          <ManseryeokTable manseryeok={SAMPLE_MANSERYEOK} />
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="03"
        title={'"왜 이 오행이 필요한가"까지, 근거로 보여드립니다'}
        description="결론만 알려드리지 않습니다. 오행 점수와 신강·신약 판정, 이 용신이 필요한 이유를 함께 보여드립니다."
      >
        <ScreenFrame>
          <SajuReportCard
            elementDistribution={SAMPLE_ELEMENT_DISTRIBUTION}
            yongsin={SAMPLE_YONGSIN}
            dayStem={SAMPLE_SAJU.day.stem}
          />
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="04"
        title="숫자가 아니라, 이야기로 읽는 사주"
        description="계산된 사실만을 재료로, 한 편의 감정서처럼 읽히는 사주풀이를 드립니다."
        tone="muted"
      >
        <ScreenFrame>
          <SajuStoryCard title={SAMPLE_REPORT.sajuStory.title} body={SAMPLE_REPORT.sajuStory.body} />
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="05"
        title="고른 이름마다, 해설과 강점을"
        description={
          <>
            작명법 점수 90점 이상인 실사용 이름만 추천합니다.
            <br className="hidden sm:inline" /> 타일을 눌러 근거를 펼쳐 보세요.
          </>
        }
      >
        <ScreenFrame>
          <CandidateShowcase />
        </ScreenFrame>
      </FeatureSection>


      <NamingPricingSection unitPrice={unitPrice} />

      <section className="mx-auto mt-4 w-full max-w-2xl px-6 text-center">
        <div className="rounded-card border border-brand-600 bg-gradient-to-br from-brand-50 to-surface p-8 shadow-[var(--shadow-brand-glow)] sm:p-10">
          <h2 className="text-title font-bold text-text-primary">이제 내 사주로 확인해 보세요</h2>
          <p className="mt-2 text-body leading-6 text-text-secondary">
            내 사주에 맞는 이름, 무료로 바로 볼 수 있어요.
          </p>
          <div className="mt-6 flex flex-col items-center gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/naming"
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-6 text-body font-semibold text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] sm:w-auto"
            >
              무료로 이름 추천받기
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/score"
              className="flex min-h-11 w-full items-center justify-center rounded-control border border-border bg-surface px-6 text-body font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] sm:w-auto"
            >
              먼저 무료로 이름 점수 확인
            </Link>
          </div>
        </div>
      </section>

      <div className="mt-12">
        <LegalNotice />
      </div>
    </main>
  );
}
