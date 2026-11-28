import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";
import Link from "next/link";
import PageHero from "@/app/components/PageHero";
import LegalNotice from "@/app/components/LegalNotice";
import SajuReportCard from "@/app/components/SajuReportCard";
import SajuStoryCard from "@/app/components/SajuStoryCard";
import FamilyManseryeokCompare from "@/app/components/FamilyManseryeokCompare";
import FeatureSection from "@/app/components/premium-about/FeatureSection";
import ScreenFrame from "@/app/components/premium-about/ScreenFrame";
import SupportingFeatures from "@/app/components/premium-about/SupportingFeatures";
import PricingSection from "@/app/components/premium-about/PricingSection";
import FamilyCandidateShowcase from "@/app/components/family-about/FamilyCandidateShowcase";
import { getFamilyPriceTiers } from "@/lib/db-family";
import type { CandidateCount } from "@/lib/naming/config";
import {
  SAMPLE_CHILD_BIRTH_LINE,
  SAMPLE_FATHER_BIRTH_LINE,
  SAMPLE_MOTHER_BIRTH_LINE,
  SAMPLE_CHILD_SAJU,
  SAMPLE_CHILD_MANSERYEOK,
  SAMPLE_FATHER_MANSERYEOK,
  SAMPLE_MOTHER_MANSERYEOK,
  SAMPLE_FAMILY_YONGSIN,
  SAMPLE_FAMILY_REPORT,
} from "@/app/components/family-about/family-sample-data";

export const metadata: Metadata = {
  title: "가족 조화 프리미엄 작명 상품 안내 | 유어네임",
  description: "자녀뿐 아니라 아빠·엄마의 사주까지 함께 분석해, 가족 전체의 조화가 최선이 되는 이름을 추천합니다.",
};

// 가족 조화 작명 소개 페이지 — app/naming/about(프리미엄 작명 소개)과 같은 레이아웃 원칙을
// 따른다(FeatureSection+ScreenFrame로 각 기능을 독립 블록으로 나누고, "이건 미리보기다"를 시각적으로
// 구분). 계산 로직 없이 실제 서비스가 만들어내는 리포트 한 건(family-sample-data.ts, CLAUDE.md
// 2.1 — 사주·오행분포·용신 부분은 실제 순수 함수로 계산한 값)을 예시로 보여준다.
// ServiceCards.tsx의 "상품 안내" 버튼이 이 페이지로 연결된다.
export default async function FamilyAboutPage() {
  if (!FAMILY_NAMING_ENABLED) notFound();
  const tiers = await getFamilyPriceTiers();
  const priceByCount: Partial<Record<CandidateCount, number>> = {};
  for (const tier of tiers) priceByCount[tier.candidateCount] = tier.price;

  return (
    <main className="flex flex-1 flex-col pb-20">
      <PageHero
        eyebrow="가족 조화 프리미엄 작명 상품 안내"
        title={
          <>
            아이 혼자가 아니라,
            <br className="hidden sm:inline" /> 가족 전체의 사주로 짓습니다
          </>
        }
        description={
          <>
            자녀의 사주만 보면 놓치는 것이 있습니다. 아빠·엄마의 사주까지 함께 반영해, 가족 전체의
            오행 균형이 조화를 이루는 이름을 추천합니다.
            <br className="hidden sm:inline" /> 아래에서 실제 가족 조화 작명 리포트가 어떤 모습인지
            부분부분 확인해 보세요.
          </>
        }
      />

      <section className="mx-auto w-full max-w-2xl px-6 text-center">
        <h2 className="text-[20px] font-bold text-text-primary">일반 프리미엄 작명과 무엇이 다른가요</h2>
        <p className="mt-2 text-[13px] leading-6 text-text-secondary">
          자녀 1명의 사주만 분석하는{" "}
          <Link href="/naming/about" className="font-medium text-brand-600 hover:underline">
            프리미엄 작명
          </Link>
          과 달리, 가족 조화 프리미엄 작명은 아빠·엄마의 사주까지 더해 &ldquo;가족 전체의 조화&rdquo;가 최선이
          되는 이름을 찾습니다. 분류 기준(일간)은 이름의 주인인 자녀로 그대로 두되, 무엇이
          부족한지는 가족 셋의 오행을 가중 합산(자녀 50%·아빠 25%·엄마 25%)해 판단합니다.
        </p>
      </section>

      <FeatureSection
        index="01"
        title="세 사람의 만세력을 한 화면에서 비교합니다"
        description={
          <>
            자녀·아빠·엄마 세 사람의 사주를 각각 계산한 뒤, 같은 기둥(시주·일주·월주·년주)끼리
            나란히 놓아 한눈에 비교할 수 있게 보여드립니다. 각자의 지장간 전체와 오행 분포는 상세
            보기에서 따로 확인할 수 있습니다.
          </>
        }
      >
        <ScreenFrame>
          <FamilyManseryeokCompare
            rows={[
              { label: "자녀", manseryeok: SAMPLE_CHILD_MANSERYEOK },
              { label: "아빠", manseryeok: SAMPLE_FATHER_MANSERYEOK },
              { label: "엄마", manseryeok: SAMPLE_MOTHER_MANSERYEOK },
            ]}
          />
          <p className="mt-3 text-[11px] text-text-secondary">
            {SAMPLE_CHILD_BIRTH_LINE} · {SAMPLE_FATHER_BIRTH_LINE} · {SAMPLE_MOTHER_BIRTH_LINE}
          </p>
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="02"
        title="자녀 혼자 볼 때와, 가족 전체로 볼 때는 다를 수 있습니다"
        description={
          <>
            아래 예시에서 자녀는 혼자 보면 오행이 넘치는 신강 사주지만, 물기가 부족한 아빠·엄마의
            사주까지 더하면 가족 전체로는 오히려 부족한 신약으로 뒤집힙니다. 자녀 개인 사주만
            봤다면 놓쳤을 방향을, 가족 조화 작명은 그대로 반영해 이름을 추천합니다.
          </>
        }
        tone="muted"
      >
        <ScreenFrame>
          <SajuReportCard
            elementDistribution={SAMPLE_FAMILY_YONGSIN.familyDistribution}
            yongsin={SAMPLE_FAMILY_YONGSIN}
            dayStem={SAMPLE_CHILD_SAJU.day.stem}
            label="가족"
          />
          <p className="mt-4 text-[13px] leading-6 text-text-primary">{SAMPLE_FAMILY_REPORT.familySummary}</p>
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="03"
        title="가족 이야기와, 부모 각각의 궁합 풀이까지"
        description={
          <>
            가족 전체를 하나의 이야기로 풀어내는 해설과 함께, 엄마-자녀·아빠-자녀 각각의 사주
            궁합도 짧은 해설로 받아보실 수 있습니다. 두 궁합 해설 모두 일간 오행 관계와 개인 용신이
            겹치는지 여부처럼, 이미 계산된 사실만 재료로 삼습니다.
          </>
        }
      >
        <ScreenFrame>
          <SajuStoryCard title={SAMPLE_FAMILY_REPORT.familyStory.title} body={SAMPLE_FAMILY_REPORT.familyStory.body} />
        </ScreenFrame>
      </FeatureSection>

      <FeatureSection
        index="04"
        title="가족 공통 용신에 맞는 이름 후보를, 직접 비교하며 고릅니다"
        description={
          <>
            자녀 성별에 맞는 실사용 이름 후보 중, 가족 공통 용신과 81수리 길격을 모두 통과한 후보만
            추천합니다. 순위를 매기지 않고 각 후보 고유의 강점을 있는 그대로 보여드리니, 아래
            타일을 눌러 실제 서비스와 동일한 방식으로 근거를 펼쳐 보세요.
          </>
        }
        tone="muted"
      >
        <ScreenFrame>
          <FamilyCandidateShowcase />
        </ScreenFrame>
      </FeatureSection>

      <SupportingFeatures />

      <PricingSection priceByCount={priceByCount} />

      <section className="mx-auto mt-4 w-full max-w-2xl px-6 text-center">
        <div className="rounded-card border border-brand-600 bg-gradient-to-br from-brand-50 to-surface p-8 shadow-[var(--shadow-brand-glow)] sm:p-10">
          <h2 className="text-[20px] font-bold text-text-primary">이제 우리 가족 사주로 확인해 보세요</h2>
          <p className="mt-2 text-[14px] leading-6 text-text-secondary">
            자녀·아빠·엄마 세 사람의 생년월일시와 자녀 성씨만 입력하면 리포트가 완성됩니다.
          </p>
          <div className="mt-6 flex flex-col items-center gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/family-naming"
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-6 text-[14px] font-semibold text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] sm:w-auto"
            >
              가족 조화 프리미엄 작명 시작하기
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/naming/about"
              className="flex min-h-11 w-full items-center justify-center rounded-control border border-border bg-surface px-6 text-[14px] font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] sm:w-auto"
            >
              자녀 1인 프리미엄 작명 보기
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

