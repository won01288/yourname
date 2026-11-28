"use client";

import { useState } from "react";
import Link from "next/link";
import type { FamilyMemberResult, FamilyNameApiResult, FamilyNameRequestPayload } from "@/app/lib/family-name-client";
import { matchReportEntry } from "@/app/lib/match-report";
import { formatBirthLine } from "@/app/lib/search-summary";
import { MORE_CANDIDATE_COUNT_MIN } from "@/lib/payment/config";
import ManseryeokTable from "./ManseryeokTable";
import SajuReportCard from "./SajuReportCard";
import FamilyManseryeokCompare from "./FamilyManseryeokCompare";
import SajuStoryCard from "./SajuStoryCard";
import CandidateTile from "./CandidateTile";
import CandidateDetail from "./CandidateDetail";
import LegalNotice from "./LegalNotice";
import AmbientBackdrop from "./AmbientBackdrop";

interface FamilyResultsDashboardProps {
  data: FamilyNameApiResult;
  onRestart: () => void;
  restartLabel?: string;
  searchPayload?: FamilyNameRequestPayload | null;
}

const MEMBER_ORDER: Array<{ key: "child" | "father" | "mother"; label: string }> = [
  { key: "child", label: "자녀" },
  { key: "father", label: "아빠" },
  { key: "mother", label: "엄마" },
];

// CLAUDE.md 0.7 — ResultsDashboard.tsx(프리미엄 작명)와 같은 레이아웃 원칙(design.md 3.1/3.2 벤토
// 그리드 + 점진적 공개)을 따르되, 3인분 사주를 "쭉 나열"하지 않고 한눈에 비교되도록 재구성했다
// (2026.8.16 갱신). ① 가족 전체 요약(SajuReportCard를 가족 합성 분포로 재사용) ② 4열×3행 비교
// 매트릭스(FamilyManseryeokCompare, 신규) ③ 각자 상세(접이식, 필요할 때만 펼침) ④ 가족 이야기 +
// 엄마·아빠 각각의 자녀 궁합 풀이 ⑤ 후보 목록 순서. CandidateTile/CandidateDetail은 Candidate
// 타입이 프리미엄 작명과 동일해 무수정 재사용한다.
export default function FamilyResultsDashboard({ data, onRestart, restartLabel, searchPayload }: FamilyResultsDashboardProps) {
  const { child, father, mother, familyYongsin, surname, candidates, report } = data;
  const [expandedIndex, setExpandedIndex] = useState<number | null>(candidates.length > 0 ? 0 : null);
  const [expandedMember, setExpandedMember] = useState<"child" | "father" | "mother" | null>(null);
  const expandedCandidate = expandedIndex !== null ? candidates[expandedIndex] : null;

  const membersByKey: Record<"child" | "father" | "mother", FamilyMemberResult> = { child, father, mother };

  return (
    <div className="mx-auto w-full max-w-3xl px-6 pb-8 pt-10">
      <div className="relative mb-6 overflow-hidden rounded-card">
        <AmbientBackdrop />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-pill bg-brand-50 px-2.5 py-1 text-caption font-medium text-brand-800">
                가족 조화 프리미엄 작명
              </span>
              {/* "같은 사주로 더 추천받기"(Phase 22) 추가 라운드에는 familyStory·궁합 스토리 자체가
                  없다(LLM 비용 최소화를 위해 애초에 생성하지 않음) — ResultsDashboard.tsx와 동일한 배지. */}
              {data.isAdditionalRound && (
                <span className="inline-flex items-center gap-1 rounded-pill bg-brand-50 px-2.5 py-1 text-caption font-medium text-brand-800">
                  추가 추천 결과입니다
                </span>
              )}
            </div>
            <h1 className="text-title-lg font-bold text-text-primary">
              {surname.hangul}(<span className="text-brand-600">{surname.hanja}</span>)씨 가족 조화 프리미엄 작명 리포트
            </h1>
            <p className="mt-1 text-body-sm text-text-secondary">자녀·아빠·엄마 세 사람의 사주를 함께 반영했습니다</p>
            {searchPayload && (
              <div className="mt-2 flex flex-col gap-0.5 text-caption text-text-secondary">
                <p>자녀 · {formatBirthLine(searchPayload.child)}</p>
                <p>아빠 · {formatBirthLine(searchPayload.father)}</p>
                <p>엄마 · {formatBirthLine(searchPayload.mother)}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border border-border bg-surface px-3.5 py-2 text-body-sm font-medium text-text-primary transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
          >
            <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true" className="shrink-0">
              <path d="M9 3 A4 4 0 1 1 3 2" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <path d="M9 1v2.5H6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            {restartLabel ?? "다시 짓기"}
          </button>
        </div>
      </div>

      {report?.familySummary && <p className="mb-8 text-body-lg leading-8 text-text-primary">{report.familySummary}</p>}

      {/* 가족 전체 사주오행표 + 요약 — SajuReportCard를 가족 합성 분포로 재사용(2026.8.16 신규).
          FamilyYongsinResult는 YongsinResult({strength,yongsin,reason})와 구조적으로 호환된다. */}
      <SajuReportCard
        elementDistribution={familyYongsin.familyDistribution}
        yongsin={familyYongsin}
        dayStem={child.saju.day.stem}
        label="가족"
      />

      {/* 세 사람의 만세력을 4열(시주·일주·월주·년주) × 3행(자녀·아빠·엄마) 매트릭스로 한눈에 비교
          (2026.8.16 신규) — 개별 상세(지장간 전체·오행 분포)는 아래 접이식에서 확인한다. */}
      <FamilyManseryeokCompare rows={MEMBER_ORDER.map(({ key, label }) => ({ label, manseryeok: membersByKey[key].manseryeok }))} />

      <section className="mb-8 flex flex-col gap-3">
        <p className="text-body-sm font-medium text-text-secondary">각자의 상세 사주(지장간 전체·오행 분포)</p>
        {MEMBER_ORDER.map(({ key, label }) => {
          const member = membersByKey[key];
          const isOpen = expandedMember === key;
          return (
            <div key={key} className="rounded-card border border-border bg-surface">
              <button
                type="button"
                onClick={() => setExpandedMember(isOpen ? null : key)}
                className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left text-body font-medium text-text-primary"
              >
                <span>{label} 상세 사주 {isOpen ? "접기" : "보기"}</span>
                <span aria-hidden="true" className={`text-brand-600 transition-transform ${isOpen ? "rotate-180" : ""}`}>
                  ▾
                </span>
              </button>
              {isOpen && (
                <div className="animate-accordion-in px-5 pb-5">
                  <ManseryeokTable manseryeok={member.manseryeok} label={label} />
                  <SajuReportCard
                    elementDistribution={member.elementDistribution}
                    yongsin={member.yongsin}
                    dayStem={member.saju.day.stem}
                    label={label}
                  />
                </div>
              )}
            </div>
          );
        })}
      </section>

      {report?.familyStory && <SajuStoryCard title={report.familyStory.title} body={report.familyStory.body} />}
      {report?.motherChildStory && <SajuStoryCard title={report.motherChildStory.title} body={report.motherChildStory.body} />}
      {report?.fatherChildStory && <SajuStoryCard title={report.fatherChildStory.title} body={report.fatherChildStory.body} />}

      {candidates.length === 0 ? (
        <section className="rounded-card border border-border bg-surface p-8 text-center shadow-[var(--shadow-card)]">
          <p className="text-body-lg font-medium text-text-primary">조건을 만족하는 이름 후보를 찾지 못했습니다.</p>
          <p className="mt-2 text-body-sm leading-6 text-text-secondary">
            발음오행 상생과 81수리 길격을 모두 만족하는 조합이 현재 한자 풀 안에서 나오지 않았습니다.
            성씨나 태어난 시각을 다시 확인한 뒤 시도해 주세요.
          </p>
          <button
            type="button"
            onClick={onRestart}
            className="mt-5 inline-flex min-h-11 items-center rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-5 text-body font-medium text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
          >
            {restartLabel ?? "다시 시도하기"}
          </button>
        </section>
      ) : (
        <>
          <h2 className="mb-1 text-title-sm font-semibold text-text-primary">추천 이름 {candidates.length}개</h2>
          <p className="mb-3 text-body-sm text-text-secondary">
            우열을 매기지 않았습니다. 각 이름의 강점을 확인하고 마음에 드는 이름을 골라 보세요.
          </p>
          <div className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {candidates.map((candidate, i) => (
              <CandidateTile
                key={candidate.hangul + i}
                candidate={candidate}
                surnameHanja={surname.hanja}
                isExpanded={expandedIndex === i}
                hanjaGlosses={matchReportEntry(report, candidate.hangul)?.hanjaGlosses ?? []}
                strengths={matchReportEntry(report, candidate.hangul)?.strengths ?? []}
                onClick={() => setExpandedIndex(expandedIndex === i ? null : i)}
              />
            ))}
          </div>

          {expandedCandidate && (
            <div className="mt-6">
              <CandidateDetail
                candidate={expandedCandidate}
                surname={surname}
                yongsin={familyYongsin.yongsin}
                explanation={matchReportEntry(report, expandedCandidate.hangul)?.explanation ?? null}
                hanjaGlosses={matchReportEntry(report, expandedCandidate.hangul)?.hanjaGlosses ?? []}
                strengths={matchReportEntry(report, expandedCandidate.hangul)?.strengths ?? []}
                onClose={() => setExpandedIndex(null)}
              />
            </div>
          )}
        </>
      )}

      {data.familyNamingResultId != null && (
        <MoreCandidatesSection
          familyNamingResultId={data.familyNamingResultId}
          moreAvailableCount={data.moreAvailableCount ?? 0}
        />
      )}

      <div className="-mx-6 mt-8">
        <LegalNotice />
      </div>
    </div>
  );
}

// "같은 사주로 더 추천받기"(Phase 22) — ResultsDashboard.tsx의 MoreCandidatesSection과 동일한
// 원칙. 이름당 정액(1,900원, 1~10개 자유 선택)이라 최소 구매 단위는 1개뿐이므로, 잔여 개수가
// MORE_CANDIDATE_COUNT_MIN(1) 미만(=0)일 때만 버튼 대신 "모두 받았다" 안내로 대체한다.
function MoreCandidatesSection({
  familyNamingResultId,
  moreAvailableCount,
}: {
  familyNamingResultId: number;
  moreAvailableCount: number;
}) {
  return (
    <section className="mt-8 rounded-card border border-border bg-surface-muted p-5 text-center">
      {moreAvailableCount >= MORE_CANDIDATE_COUNT_MIN ? (
        <>
          <p className="mb-3 text-body-sm leading-6 text-text-secondary">
            이미 추천된 이름은 제외하고, 같은 사주로 최대 {moreAvailableCount}개 더 추천받을 수 있어요.
          </p>
          <Link
            href={`/family-naming?more=1&parentId=${familyNamingResultId}`}
            className="inline-flex min-h-11 w-fit items-center gap-1 rounded-control border border-brand-600 px-4 text-body font-semibold text-brand-600 transition-colors hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface-muted)]"
          >
            같은 사주로 이름 더 추천받기
          </Link>
        </>
      ) : (
        <p className="text-body-sm text-text-secondary">이 사주로 추천 가능한 이름을 모두 받으셨어요.</p>
      )}
    </section>
  );
}
