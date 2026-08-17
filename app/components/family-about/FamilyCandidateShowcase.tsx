"use client";

import { useState } from "react";
import CandidateTile from "@/app/components/CandidateTile";
import CandidateDetail from "@/app/components/CandidateDetail";
import { SAMPLE_FAMILY_CANDIDATES, SAMPLE_FAMILY_REPORT, SAMPLE_SURNAME, SAMPLE_FAMILY_YONGSIN } from "./family-sample-data";

// premium-about/CandidateShowcase.tsx와 동일한 인터랙티브 데모 — 가족 공통 용신 기준으로 뽑힌
// 샘플 후보 3개를 타일로 보여주고, 눌러서 근거를 펼쳐볼 수 있다. CandidateTile/CandidateDetail은
// Candidate 타입이 프리미엄 작명과 동일해 무수정 재사용한다(CLAUDE.md 0.7).
export default function FamilyCandidateShowcase() {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(0);
  const expandedCandidate = expandedIndex !== null ? SAMPLE_FAMILY_CANDIDATES[expandedIndex] : null;
  const expandedEntry = expandedIndex !== null ? SAMPLE_FAMILY_REPORT.candidates[expandedIndex] : null;

  return (
    <div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {SAMPLE_FAMILY_CANDIDATES.map((candidate, i) => (
          <CandidateTile
            key={candidate.hangul}
            candidate={candidate}
            surnameHanja={SAMPLE_SURNAME.hanja}
            isExpanded={expandedIndex === i}
            hanjaGlosses={SAMPLE_FAMILY_REPORT.candidates[i]?.hanjaGlosses ?? []}
            strengths={SAMPLE_FAMILY_REPORT.candidates[i]?.strengths ?? []}
            onClick={() => setExpandedIndex(expandedIndex === i ? null : i)}
          />
        ))}
      </div>

      {expandedCandidate && expandedEntry && (
        <div className="mt-4">
          <CandidateDetail
            candidate={expandedCandidate}
            surname={SAMPLE_SURNAME}
            yongsin={SAMPLE_FAMILY_YONGSIN.yongsin}
            explanation={expandedEntry.explanation}
            hanjaGlosses={expandedEntry.hanjaGlosses}
            strengths={expandedEntry.strengths}
            onClose={() => setExpandedIndex(null)}
          />
        </div>
      )}
    </div>
  );
}
