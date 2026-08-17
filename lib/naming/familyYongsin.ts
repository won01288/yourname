// CLAUDE.md 8.2 — 가족 공통 용신 도출 (규칙 엔진). 순수 함수만. 외부 import 금지.
// 규칙 근거: CLAUDE.md 3.11(가족 조화 작명 서비스). LLM은 이 결과를 서술만 하고 판정하지 않는다 (2.3).
//
// 용신 이론(인성·비겁·식상·관성)은 한 사람의 일간(day master)을 기준으로 정의되므로, 부모 2명+
// 자녀 3명의 용신을 단순 평균할 수 없다(각자 일간이 다르면 "인성"이 가리키는 오행 자체가 다르다).
// 대신 분류 기준(일간)은 자녀로 고정하고("자녀 사주가 여전히 이름의 주인"), "무엇이 부족한가"만
// 가족 전체의 가중 합성 오행분포로 판단한다 — yongsin.ts의 judgeStrength/calculateStrengthScore가
// 이미 "이 사주의" 분포가 아닌 임의의 ElementDistribution을 받을 수 있는 시그니처라는 점을 이용해,
// judgeStrength(자녀사주, 가족합성분포)를 그대로 호출하면 새 강약 판정 로직 없이
// "자녀 일간 기준으로 가족 합성 분포가 신강/신약인가"를 계산할 수 있다.

import type { Saju, ElementDistribution, Element, YongsinResult, PhoneticLinkGrade } from "./types";
import { aggregateElements } from "./elements";
import {
  judgeStrength,
  calculateStrengthScore,
  resourceOf,
  outputOf,
  officerOf,
  withReading,
  withReadingList,
} from "./yongsin";
import { classifyPhoneticLink } from "./score";
import { STEM_ELEMENT, FAMILY_YONGSIN_WEIGHTS } from "./config";

export interface FamilyYongsinResult {
  /** 항상 길이 2([주용신, 보조용신]) — 자녀 일간 기준. candidates.ts의 wonhaengScore가 그대로 소비한다. */
  yongsin: Element[];
  /** 자녀 일간 기준으로, 가족 합성 분포(familyDistribution)를 판정한 결과. */
  strength: "신강" | "신약";
  /** FAMILY_YONGSIN_WEIGHTS로 가중합성한 오행분포. 개인 분포와 동일한 불변식(합계 8)을 유지한다. */
  familyDistribution: ElementDistribution;
  /** 자녀 개인 오행분포(화면/LLM에서 "가족 전체와 자녀 개인의 차이"를 비교 서술할 때 재료로 쓴다). */
  childDistribution: ElementDistribution;
  fatherDistribution: ElementDistribution;
  motherDistribution: ElementDistribution;
  reason: string;
}

// 가중평균이므로, 각 개인 분포의 합이 항상 8(ELEMENT_DISTRIBUTION_TOTAL, 3.3.1)이면 합성 결과의
// 합도 항상 8로 보존된다 — candidates.ts wonhaengScore의 "평균(ELEMENT_DISTRIBUTION_TOTAL/5)" 비교
// 로직과 별도 수정 없이 그대로 호환된다.
function combineDistributions(
  child: ElementDistribution,
  father: ElementDistribution,
  mother: ElementDistribution
): ElementDistribution {
  const { child: cw, father: fw, mother: mw } = FAMILY_YONGSIN_WEIGHTS;
  const totalWeight = cw + fw + mw;
  const elements: Element[] = ["木", "火", "土", "金", "水"];

  const result = {} as ElementDistribution;
  for (const el of elements) {
    result[el] = (child[el] * cw + father[el] * fw + mother[el] * mw) / totalWeight;
  }
  return result;
}

function buildFamilyReason(
  dayMasterElement: Element,
  strength: "신강" | "신약",
  yongsin: Element[],
  score: ReturnType<typeof calculateStrengthScore>
): string {
  const { child: cw, father: fw, mother: mw } = FAMILY_YONGSIN_WEIGHTS;
  const totalWeight = cw + fw + mw;
  const pct = (w: number) => Math.round((w / totalWeight) * 100);

  const monthPhrase = score.monthSupportsStrength
    ? "가족 합성 분포에서 자녀의 월지(태어난 달의 지지) 오행도 일간 편이라 힘을 더 보태줘서"
    : "가족 합성 분포에서 자녀의 월지(태어난 달의 지지) 오행은 일간 편이 아니라서";
  const strengthPhrase = strength === "신강" ? "힘이 강한 편(신강)" : "힘이 약한 편(신약)";
  const balancePhrase =
    strength === "신강"
      ? "가족 전체로 보아 기운이 넘치는 쪽이니 그 기운을 덜어내거나 눌러줄"
      : "가족 전체로 보아 기운이 부족한 쪽이니 그 기운을 채워줄";

  return (
    `이 판정은 자녀 개인 사주가 아니라, 자녀 ${pct(cw)}%·아빠 ${pct(fw)}%·엄마 ${pct(mw)}% 가중치로 ` +
    `합산한 가족 전체 오행분포를 기준으로 계산했다. 분류 기준(일간)은 이름의 주인인 자녀로 고정한다 — ` +
    `자녀의 일간(태어난 날의 천간)은 ${withReading(dayMasterElement)} 오행이다. ` +
    `가족 합성 분포에서 일간과 같은 오행인 비겁(比劫)과 일간을 도와주는 오행인 인성(印星)의 힘을 ` +
    `합치면 전체 ${score.totalScore.toFixed(2)} 중 ${score.supportScore.toFixed(2)}` +
    `(${(score.ratio * 100).toFixed(1)}%)이다. ${monthPhrase}, 일간의 ${strengthPhrase}으로 판단했다. ` +
    `${balancePhrase} ${withReadingList(yongsin)} 오행을 가족 공통 용신(가족 전체의 부족하거나 넘치는 ` +
    `기운을 조절해 균형을 잡아주는 오행)으로 삼는다.`
  );
}

// 부모 2명+자녀의 사주로 "가족 공통 용신"을 도출한다. 억부 공식(신강: 식상·관성 / 신약: 인성·비겁)
// 자체는 yongsin.ts의 것을 그대로 재사용하며, 이 함수가 새로 정의하는 것은 오직 "가족 합성
// 오행분포를 어떻게 만드는가"(combineDistributions)뿐이다.
export function deriveFamilyYongsin(child: Saju, father: Saju, mother: Saju): FamilyYongsinResult {
  const childDistribution = aggregateElements(child);
  const fatherDistribution = aggregateElements(father);
  const motherDistribution = aggregateElements(mother);
  const familyDistribution = combineDistributions(childDistribution, fatherDistribution, motherDistribution);

  const dayMasterElement = STEM_ELEMENT[child.day.stem];
  if (!dayMasterElement) throw new Error(`알 수 없는 일간: ${child.day.stem}`);

  const strength = judgeStrength(child, familyDistribution);
  const score = calculateStrengthScore(child, familyDistribution);

  const yongsin: Element[] =
    strength === "신강"
      ? [outputOf(dayMasterElement), officerOf(dayMasterElement)]
      : [resourceOf(dayMasterElement), dayMasterElement];

  const reason = buildFamilyReason(dayMasterElement, strength, yongsin, score);

  return {
    yongsin,
    strength,
    familyDistribution,
    childDistribution,
    fatherDistribution,
    motherDistribution,
    reason,
  };
}

// CLAUDE.md 3.11 확장 — 부모 1명과 자녀의 사주 궁합(사주풀이 "엄마-아기"/"아빠-아기" 섹션)을 위한
// 결정적 사실. 새 판정을 만드는 게 아니라, 이미 실제 명리학 궁합 관행에서 쓰이는 "두 사람 일간의
// 오행 관계"를 score.ts의 classifyPhoneticLink()로 그대로 재사용한다 — 이 함수는 이름 이론에
// 특화된 게 아니라 SANGSAENG_ORDER 기반의 순수 오행 관계 분류기라, 발음오행 흐름이든 일간 비교든
// 같은 결과를 내야 divergence가 생기지 않는다(8.3). "부모 요소 → 자녀 요소" 방향으로 분류해,
// 상생이면 "부모가 자녀를 생함"(순한 흐름), 역상생이면 "자녀가 부모를 생함"(방향이 반대)으로 읽는다.
export interface ParentChildRelation {
  parentLabel: "아빠" | "엄마";
  parentDayMasterElement: Element;
  childDayMasterElement: Element;
  /** "부모 일간 → 자녀 일간" 방향의 오행 관계. */
  dayMasterRelation: PhoneticLinkGrade;
  /** 부모 개인 용신과 자녀 개인 용신이 겹치는 오행(0~2개) — 순수 집합 교집합. */
  sharedYongsinElements: Element[];
}

export function analyzeParentChildRelation(
  parentLabel: "아빠" | "엄마",
  parentSaju: Saju,
  parentYongsin: YongsinResult,
  childSaju: Saju,
  childYongsin: YongsinResult
): ParentChildRelation {
  const parentDayMasterElement = STEM_ELEMENT[parentSaju.day.stem];
  const childDayMasterElement = STEM_ELEMENT[childSaju.day.stem];
  if (!parentDayMasterElement) throw new Error(`알 수 없는 일간: ${parentSaju.day.stem}`);
  if (!childDayMasterElement) throw new Error(`알 수 없는 일간: ${childSaju.day.stem}`);

  const dayMasterRelation = classifyPhoneticLink(parentDayMasterElement, childDayMasterElement);
  const sharedYongsinElements = parentYongsin.yongsin.filter((el) => childYongsin.yongsin.includes(el));

  return { parentLabel, parentDayMasterElement, childDayMasterElement, dayMasterRelation, sharedYongsinElements };
}
