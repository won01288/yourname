// 진단 전용 스크립트(CLAUDE.md 0.7) — 가족 조화 작명 파이프라인(saju→familyYongsin→candidates→llm)
// 전체를 실 DB + 실 Claude API로 한 번 실행해 스모크 테스트한다. repro-candidates.ts(프리미엄
// 작명)와 동일한 성격. 결과를 DB에 저장하지 않는다(payment 계층을 거치지 않고 함수를 직접 호출).
// 실행: npx tsx --env-file=.env.local scripts/debug/repro-family-candidates.ts
import { getSaju } from "../../lib/saju";
import { getSurnameByHangul, getEligibleHanjaPool, getAllNumerology81, getGivenNamesByGender } from "../../lib/db";
import { aggregateElements } from "../../lib/naming/elements";
import { deriveYongsin } from "../../lib/naming/yongsin";
import { deriveFamilyYongsin, analyzeParentChildRelation } from "../../lib/naming/familyYongsin";
import { buildManseryeok } from "../../lib/naming/manseryeok";
import { buildCandidatesDetailed } from "../../lib/naming/candidates";
import { explainFamilyCandidates, type FamilyMemberFacts } from "../../lib/llm/explainFamily";
import type { Gender } from "../../lib/naming/types";

async function main() {
  const surnameHangul = "김";
  const gender: Gender = "M";
  const candidateCount = 3;

  const surnames = await getSurnameByHangul(surnameHangul);
  const surname = surnames[0];
  if (!surname) {
    console.error(`성씨를 찾을 수 없습니다: ${surnameHangul}`);
    process.exit(1);
  }

  const [childSaju, fatherSaju, motherSaju] = await Promise.all([
    getSaju({ year: 2020, month: 5, day: 15, hour: 10, minute: 0, isLunar: false }),
    getSaju({ year: 1990, month: 3, day: 2, hour: 8, minute: 0, isLunar: false }),
    getSaju({ year: 1992, month: 11, day: 20, hour: 14, minute: 0, isLunar: false }),
  ]);

  const childDistribution = aggregateElements(childSaju);
  const fatherDistribution = aggregateElements(fatherSaju);
  const motherDistribution = aggregateElements(motherSaju);

  const childYongsin = deriveYongsin(childSaju, childDistribution);
  const fatherYongsin = deriveYongsin(fatherSaju, fatherDistribution);
  const motherYongsin = deriveYongsin(motherSaju, motherDistribution);

  const childManseryeok = buildManseryeok(childSaju);
  const fatherManseryeok = buildManseryeok(fatherSaju);
  const motherManseryeok = buildManseryeok(motherSaju);

  const familyYongsin = deriveFamilyYongsin(childSaju, fatherSaju, motherSaju);
  console.log("=== 가족 공통 용신 ===");
  console.log(`${familyYongsin.strength} / 용신: ${familyYongsin.yongsin.join(",")}`);
  console.log(familyYongsin.reason);
  console.log();

  const motherChildRelation = analyzeParentChildRelation("엄마", motherSaju, motherYongsin, childSaju, childYongsin);
  const fatherChildRelation = analyzeParentChildRelation("아빠", fatherSaju, fatherYongsin, childSaju, childYongsin);
  console.log("=== 엄마-자녀 궁합 사실 ===");
  console.log(`일간 관계: ${motherChildRelation.dayMasterRelation}, 공유 용신: ${motherChildRelation.sharedYongsinElements.join(",") || "없음"}`);
  console.log("=== 아빠-자녀 궁합 사실 ===");
  console.log(`일간 관계: ${fatherChildRelation.dayMasterRelation}, 공유 용신: ${fatherChildRelation.sharedYongsinElements.join(",") || "없음"}`);
  console.log();

  const oppositeGender: Gender = gender === "M" ? "F" : "M";
  const [hanjaPool, numerologyTable, curatedGivenNames, oppositeGenderGivenNames] = await Promise.all([
    getEligibleHanjaPool(),
    getAllNumerology81(),
    getGivenNamesByGender(gender),
    getGivenNamesByGender(oppositeGender),
  ]);
  const oppositeGenderFrequency = new Map(oppositeGenderGivenNames.map((n) => [n.hangul, n.frequency]));

  const { candidates } = buildCandidatesDetailed({
    surnameStroke: surname.strokeOriginal,
    surnameElement: surname.initialElement,
    yongsin: familyYongsin.yongsin,
    distribution: familyYongsin.familyDistribution,
    hanjaPool,
    numerologyTable,
    curatedGivenNames,
    candidateCount,
    oppositeGenderFrequency,
  });

  console.log(`=== 후보 ${candidates.length}개 ===`);
  for (const c of candidates) {
    console.log(`${surname.hanja}${c.hangul} (${c.hanja.map((h) => h.char).join("")})`);
  }
  console.log();

  if (candidates.length === 0) {
    console.error("후보가 0개라 LLM 호출을 생략합니다.");
    return;
  }

  const memberFacts = (
    role: FamilyMemberFacts["role"],
    label: FamilyMemberFacts["label"],
    saju: typeof childSaju,
    manseryeok: typeof childManseryeok,
    distribution: typeof childDistribution,
    yongsin: typeof childYongsin
  ): FamilyMemberFacts => ({ role, label, saju, manseryeok, distribution, yongsin });

  console.log("=== Claude API 호출 중... ===");
  const report = await explainFamilyCandidates({
    child: memberFacts("child", "자녀", childSaju, childManseryeok, childDistribution, childYongsin),
    father: memberFacts("father", "아빠", fatherSaju, fatherManseryeok, fatherDistribution, fatherYongsin),
    mother: memberFacts("mother", "엄마", motherSaju, motherManseryeok, motherDistribution, motherYongsin),
    familyYongsin,
    motherChildRelation,
    fatherChildRelation,
    surname,
    candidates,
  });

  console.log("=== familySummary ===");
  console.log(report.familySummary);
  console.log();
  console.log("=== familyStory ===");
  console.log(report.familyStory?.title);
  console.log(report.familyStory?.body);
  console.log();
  console.log("=== motherChildStory ===");
  console.log(report.motherChildStory?.title);
  console.log(report.motherChildStory?.body);
  console.log();
  console.log("=== fatherChildStory ===");
  console.log(report.fatherChildStory?.title);
  console.log(report.fatherChildStory?.body);
  console.log();
  console.log(`=== candidates 해설 (${report.candidates.length}개) ===`);
  for (const c of report.candidates) {
    console.log(`--- ${c.hangul} ---`);
    console.log(`hanjaGlosses: ${JSON.stringify(c.hanjaGlosses)}`);
    console.log(`strengths: ${JSON.stringify(c.strengths)}`);
    console.log(`explanation(앞 300자): ${c.explanation.slice(0, 300)}...`);
    console.log();
  }

  // 스키마 만족 여부 최소 검증(런타임 assert) — 실제 응답이 타입과 어긋나면 여기서 즉시 드러난다.
  if (!report.familySummary || !report.familyStory?.title || !report.familyStory?.body) {
    throw new Error("familySummary/familyStory가 비어 있습니다.");
  }
  if (!report.motherChildStory?.title || !report.motherChildStory?.body) {
    throw new Error("motherChildStory가 비어 있습니다.");
  }
  if (!report.fatherChildStory?.title || !report.fatherChildStory?.body) {
    throw new Error("fatherChildStory가 비어 있습니다.");
  }
  if (report.candidates.length !== candidates.length) {
    throw new Error(`candidates 개수 불일치: 요청 ${candidates.length} vs 응답 ${report.candidates.length}`);
  }
  for (const c of report.candidates) {
    if (!c.hangul || !c.explanation || c.strengths.length !== 3 || c.hanjaGlosses.length === 0) {
      throw new Error(`후보 ${c.hangul} 응답이 스키마를 만족하지 않습니다: ${JSON.stringify(c)}`);
    }
  }
  console.log("=== 스키마 검증 통과 ===");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
