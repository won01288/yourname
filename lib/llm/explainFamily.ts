// CLAUDE.md 8.2 — 가족 조화 작명 서비스(0.7)의 LLM 설명 계층. saju → db → naming 파이프라인 바깥,
// 후보가 확정된 뒤에만 호출한다(2.3, 8.2). explain.ts(isAdditionalRound 분기)처럼 플래그로 얹지
// 않고 별도 파일로 분리했다 — 사실 블록(3인 사주×3·만세력×3·가족 합성 근거)과 서술 관점이
// explain.ts의 "전부 1인 단수 필드"라는 불변식과 근본적으로 다르기 때문이다. 정말 동일한 부분
// (오행 "한자(음)" 표기·소제목 규칙·한자 훈/뜻풀이·강점 스키마·후보 나열 형식)만 explain.ts에서
// export해 재사용한다(8.3).
//
// 여기서도 사주를 세우거나 오행/수리/용신을 판정하지 않는다 — 이미 코드가 계산한 사실(개인
// 용신 3인분 + familyYongsin.ts가 계산한 가족 공통 용신)만 전달해 서술만 받는다(2.3).

import type Anthropic from "@anthropic-ai/sdk";
import type { Candidate, ElementDistribution, Manseryeok, Saju, Surname, YongsinResult } from "@/lib/naming/types";
import type { FamilyYongsinResult, ParentChildRelation } from "@/lib/naming/familyYongsin";
import { ELEMENT_READING } from "@/lib/naming/config";
import {
  getClient,
  elementPercent,
  buildManseryeokLine,
  buildCandidateLines,
  buildCommonInstructions,
  buildHanjaGlossesInstructions,
  buildStrengthsInstructions,
  HANJA_GLOSSES_SCHEMA,
  STRENGTHS_SCHEMA,
  type HanjaGloss,
} from "./explain";

export type FamilyRole = "child" | "father" | "mother";

export interface FamilyMemberFacts {
  role: FamilyRole;
  /** 화면·프롬프트에 쓰는 한글 라벨. */
  label: "자녀" | "아빠" | "엄마";
  saju: Saju;
  manseryeok: Manseryeok;
  distribution: ElementDistribution;
  /** 이 사람 혼자만의 개인 용신(참고·비교 서술용). 실제 후보 생성에는 쓰이지 않는다 —
   * familyYongsin이 그 역할을 대신한다. */
  yongsin: YongsinResult;
}

export interface ExplainFamilyCandidatesInput {
  child: FamilyMemberFacts;
  father: FamilyMemberFacts;
  mother: FamilyMemberFacts;
  familyYongsin: FamilyYongsinResult;
  /** 엄마-아기, 아빠-아기 각각의 결정적 궁합 사실(lib/naming/familyYongsin.ts의
   * analyzeParentChildRelation) — 일간 오행 관계 + 개인 용신 공유 여부. LLM은 이 사실만 서술한다. */
  motherChildRelation: ParentChildRelation;
  fatherChildRelation: ParentChildRelation;
  surname: Surname;
  candidates: Candidate[];
  /** "같은 사주로 더 추천받기"(Phase 22, explain.ts의 isAdditionalRound와 동일한 원칙) — true면
   * familySummary·familyStory·motherChildStory·fatherChildStory를 생성하지 않는다(이미 최초
   * 라운드에서 한 번 보여준 가족 이야기를 매 라운드 반복 생성하는 LLM 비용을 없앤다). 생략(기본
   * false)이면 기존과 동일하게 전부 생성한다. */
  isAdditionalRound?: boolean;
}

export interface FamilyNamingReport {
  /** "같은 사주로 더 추천받기" 추가 라운드에는 없다(explain.ts의 summary와 동일한 원칙). */
  familySummary?: string;
  familyStory?: { title: string; body: string };
  /** 엄마-아기 사주 궁합 풀이. 위와 같은 이유로 추가 라운드에는 없다. */
  motherChildStory?: { title: string; body: string };
  /** 아빠-아기 사주 궁합 풀이. 위와 같은 이유로 추가 라운드에는 없다. */
  fatherChildStory?: { title: string; body: string };
  candidates: Array<{
    hangul: string;
    explanation: string;
    hanjaGlosses: HanjaGloss[];
    strengths: string[];
  }>;
}

function buildMemberFactsBlock(facts: FamilyMemberFacts): string {
  const { label, saju, manseryeok, distribution, yongsin } = facts;
  const manseryeokLines = buildManseryeokLine(manseryeok);

  return `[${label} 사주]
연주 ${saju.year.stem}${saju.year.branch} / 월주 ${saju.month.stem}${saju.month.branch} / 일주 ${saju.day.stem}${saju.day.branch} / 시주 ${saju.hour.stem}${saju.hour.branch}

[${label} 만세력 상세 — 십신(十神)·공망(空亡)]
${manseryeokLines}
(괄호는 ${label}의 일간 ${saju.day.stem} 기준 십신. [공망]이 붙은 지지는 ${label}의 공망에 해당한다.)

[${label} 오행 분포 (비율, 반올림 %)]
木 ${elementPercent(distribution.木)}% 火 ${elementPercent(distribution.火)}% 土 ${elementPercent(distribution.土)}% 金 ${elementPercent(distribution.金)}% 水 ${elementPercent(distribution.水)}%

[${label} 개인 신강/신약 및 개인 용신 — 참고용]
${yongsin.strength} — 개인 용신: ${yongsin.yongsin.join("·")}
(이 개인 용신은 ${label} 한 사람만의 사주 기준이며, 실제 이름 후보 생성에는 쓰이지 않았다. 아래
[가족 공통 용신]이 실제로 후보를 만든 기준이다 — 서술할 때 이 둘을 혼동하지 마라.)
`;
}

function buildFamilyYongsinBlock(familyYongsin: FamilyYongsinResult): string {
  return `[가족 공통 용신 — 이름 후보를 실제로 만든 기준]
${familyYongsin.strength} — 가족 공통 용신: ${familyYongsin.yongsin.join("·")}
판정 근거: ${familyYongsin.reason}
`;
}

// "부모 일간 → 자녀 일간" 오행 관계를 사람이 읽을 문장으로 옮긴다. 판정(dayMasterRelation)
// 자체는 이미 classifyPhoneticLink()가 끝냈고, 여기서는 그 결과를 설명만 한다(2.3).
const DAY_MASTER_RELATION_PHRASE: Record<ParentChildRelation["dayMasterRelation"], string> = {
  상생: "부모가 자녀를 생(生)하는 순한 흐름",
  역상생: "자녀가 부모를 생(生)하는, 방향이 반대인 흐름",
  비화: "부모와 자녀가 같은 오행이라 기질이 서로 닮은 관계",
  상극: "두 오행이 부딪히는(剋) 관계",
};

function withReadingLabel(element: ParentChildRelation["parentDayMasterElement"]): string {
  return `${element}(${ELEMENT_READING[element]})`;
}

function buildRelationBlock(otherLabel: "엄마" | "아빠", relation: ParentChildRelation): string {
  const sharedText =
    relation.sharedYongsinElements.length > 0
      ? `${relation.sharedYongsinElements.map(withReadingLabel).join("·")} — 이 오행을 채우는 방향이 두 사람 모두에게 유익하다`
      : "겹치는 오행 없음 — 두 사람이 필요로 하는 오행 자체가 서로 다르다";

  return `[${otherLabel}-자녀 궁합 사실]
${otherLabel} 일간 ${withReadingLabel(relation.parentDayMasterElement)} → 자녀 일간 ${withReadingLabel(relation.childDayMasterElement)}: ${relation.dayMasterRelation}(${DAY_MASTER_RELATION_PHRASE[relation.dayMasterRelation]})
개인 용신 공유: ${sharedText}
`;
}

function buildFamilyFactsBlock(input: ExplainFamilyCandidatesInput): string {
  const { child, father, mother, familyYongsin, motherChildRelation, fatherChildRelation, surname, candidates } = input;
  const candidateLines = buildCandidateLines(surname, candidates);

  return `다음은 이미 코드로 계산·검증이 끝난 사실이다. 이 사실만 근거로 삼아 해설을 작성하라. 새로운 획수·오행·용신을 스스로 판단하지 마라. 이 서비스는 자녀 1명의 이름을, 부모(아빠·엄마) 사주까지 함께 반영해 "가족 전체의 조화"가 최선이 되도록 추천한다.

${buildMemberFactsBlock(child)}
${buildMemberFactsBlock(father)}
${buildMemberFactsBlock(mother)}
${buildFamilyYongsinBlock(familyYongsin)}
${buildRelationBlock("엄마", motherChildRelation)}
${buildRelationBlock("아빠", fatherChildRelation)}
[성씨]
${surname.hangul}(${surname.hanja}), 원획 ${surname.strokeOriginal}, 초성 발음오행 ${surname.initialElement}

[이름 후보 ${candidates.length}개]
${candidateLines}
`;
}

function buildFamilySummarySchema() {
  return {
    type: "string",
    description:
      "자녀·아빠·엄마 세 사람의 사주를 합쳐 가족 공통 용신을 어떻게 도출했는지에 대한 2~3문장 요약. " +
      "전문 용어(신강/신약·용신 등)는 그대로 쓰되 짧은 풀이를 곁들인다.",
  } as const;
}

function buildFamilyStorySchema() {
  return {
    type: "object",
    description:
      "세 사람의 사주를 하나의 가족 이야기로 감성적·은유적으로 풀어내는 해설. 점술적 단정(운명 예언)이 " +
      "아니라, 이미 주어진 사실을 비유로 표현하는 정서적 글쓰기다.",
    properties: {
      title: {
        type: "string",
        description: "이 가족의 조합을 압축한 은유적 소제목 한 줄 (예: '서로 다른 세 계절이 만나 이루는 봄')",
      },
      body: {
        type: "string",
        description:
          "에세이처럼 읽히는 감성 해설. 정확히 2개의 주제로 구성하며, 분량은 한 주제당 소제목 + 2~3개 문단 " +
          "수준으로 길게 쓴다. 각 주제는 '**소제목**' 형태로 단독 줄에 쓴 소제목으로 시작하고(앞뒤로 빈 줄 " +
          "한 줄씩), 소제목은 번호나 설명체가 아니라 이 가족을 관통하는 은유를 그대로 담은 대화체 문구여야 " +
          "한다. 첫 번째 주제는 자녀·아빠·엄마 세 사람 각자의 오행 기운이 서로 어떻게 다른지(무엇이 " +
          "풍부하고 무엇이 부족한지)를 하나의 비유로 풀어 '이 가족이 지금 어떤 모습인가'를 그림처럼 " +
          "보여주고, 두 번째 주제는 가족 공통 용신이 왜 필요한지, 그것이 이 이름으로 채워지면 가족 " +
          "전체에 어떤 효과가 생기는지를 설명한다. 두 주제 모두 하나의 비유 세계관을 공유해야 하며 중간에 " +
          "비유가 바뀌면 안 된다. 전문용어는 등장 직후 쉬운 말로 바로 풀이한다. 마지막 문단은 가족에게 " +
          "건네는 따뜻한 조언으로 맺는다.",
      },
    },
    required: ["title", "body"],
    additionalProperties: false,
  } as const;
}

// explain.ts의 buildExplanationDescription과 구조가 같되, ①단계 앞에 "가족 오행 지도" 단계가
// 추가된다 — 세 사람의 개인 분포(이미 계산된 사실)를 비교해 "무엇이 부족한가"를 서술하는 것이라
// 새 판정이 아니다(2.3). hasStory(=isAdditionalRound가 아님)에 따라 ⓪/④ 단계의 familyStory 참조
// 문구만 달라진다(explain.ts의 hasStory 분기와 동일한 원칙, Phase 22).
function buildFamilyExplanationDescription(hasStory: boolean): string {
  const step0 = hasStory
    ? "⓪ 가족 오행 지도 — 위 [자녀]·[아빠]·[엄마] 오행 분포를 비교해, 누가 어떤 오행이 풍부하고 누가 " +
      "부족한지, 그래서 가족 전체로 보면 무엇이 가장 부족한지(=가족 공통 용신)를 그림처럼 요약해 이 " +
      "후보로 넘어가는 도입부를 놓는다(familyStory의 반복이 아니라, 이 후보로 이어지는 다리 역할)."
    : "⓪ 가족 오행 지도 — 위 [자녀]·[아빠]·[엄마] 오행 분포를 비교해, 누가 어떤 오행이 풍부하고 누가 " +
      "부족한지, 그래서 가족 전체로 보면 무엇이 가장 부족한지(=가족 공통 용신)를 그림처럼 요약해 이 " +
      "후보로 넘어가는 도입부를 놓는다.";
  const step4 = hasStory
    ? "④ 종합 마무리 — 위 세 가지(오행·소리·글자·숫자)가 어떻게 하나의 방향으로 수렴하는지 정리하고, " +
      "familyStory에서 쓴 것과 같은 비유 세계관을 다시 불러와 연결지어 맺는다."
    : "④ 종합 마무리 — 위 세 가지(오행·소리·글자·숫자)가 어떻게 하나의 방향으로 수렴하는지 정리하며 맺는다.";

  return (
    "이 후보를 추천하는 이유를 다음 6단계 구조로, 촘촘하게(단계마다 최소 한 문단 이상) 풀어 쓴다. 각 " +
    "단계는 '**소제목**' 형태로 단독 줄에 쓴 소제목으로 시작하며(빈 줄로 앞뒤 문단과 구분), 번호를 붙여도 " +
    `된다(예: '⓪ 가족의 오행 지도'). ${step0} ` +
    "① 발음오행의 흐름 — 이름 소리를 오행으로 바꿨을 때 왜 좋은 흐름인지 상생(相生) 원리를 비유로 " +
    "풀어 설명한다. ② 자원오행 — 이름을 이루는 한자 각각에 대해 오행 속성과 가족 공통 용신 일치 여부, " +
    "글자가 원래 가진 뜻과 이미지, 그 이미지가 왜 이 가족에게 어울리는지를 따로따로 설명하고, 두 글자가 " +
    "서로 어떤 역할을 분담하는지까지 짚는다. ③ 수리사격 — 원형이정 네 숫자를 각각이 인생의 어느 " +
    `시기를 뜻하는지 설명한 뒤, 그 네 시기가 고르게 좋다는 것이 실질적으로 어떤 의미인지 비유로 ` +
    `풀어 쓴다. ${step4} 인명용 한자·` +
    "불용문자 필터를 통과했다는 사실은 ② 안에서 자연스럽게 한 번 언급한다. 전문 용어는 그대로 쓰되 " +
    "매번 쉬운 풀이나 비유를 곁들인다. 위에 주어진 근거만 언급하고 새 판정을 만들지 않는다."
  );
}

function buildRelationStorySchema(otherLabel: "엄마" | "아빠") {
  return {
    type: "object",
    description: `${otherLabel}와 자녀 두 사람만의 사주 궁합을 감성적으로 풀어내는 짧은 해설. 위 [${otherLabel}-자녀 궁합 사실]에 있는 일간 오행 관계·개인 용신 공유 여부만 재료로 삼는다. 점술적 단정이 아니라 이미 주어진 사실을 비유로 표현하는 정서적 글쓰기다.`,
    properties: {
      title: {
        type: "string",
        description: `이 두 사람의 관계를 압축한 은유적 소제목 한 줄 (예: '${otherLabel === "엄마" ? "잔잔한 물과 뜨거운 불이 만나는 자리" : "단단한 흙 위에 자라는 어린 나무"}')`,
      },
      body: {
        type: "string",
        description:
          "정확히 1개의 주제로 구성된 2~3문단 분량의 짧은 에세이. '**소제목**' 형태의 단독 줄 소제목으로 " +
          `시작하고(앞뒤 빈 줄), [${otherLabel}-자녀 궁합 사실]의 일간 관계(상생/역상생/비화/상극)가 두 ` +
          "사람 사이에 어떤 정서적 흐름을 만드는지, 개인 용신이 겹치는지 여부가 무엇을 뜻하는지를 하나의 " +
          "비유로 풀어라. 상극이나 역상생이라도 '나쁘다/안 맞는다'는 단정이 아니라, 서로 다른 기질이 " +
          "만나 균형을 이루는 자연스러운 관계로 따뜻하게 서술해라(예: 상극도 서로를 다듬어주는 관계로, " +
          "역상생도 자녀가 부모에게 활력을 주는 관계로 읽을 수 있다). 마지막 문장은 두 사람에게 건네는 " +
          "짧은 조언으로 맺는다.",
      },
    },
    required: ["title", "body"],
    additionalProperties: false,
  } as const;
}

function buildFamilyCandidatesArraySchema(hasStory: boolean) {
  return {
    type: "array",
    items: {
      type: "object",
      properties: {
        hangul: { type: "string" },
        explanation: { type: "string", description: buildFamilyExplanationDescription(hasStory) },
        hanjaGlosses: HANJA_GLOSSES_SCHEMA,
        strengths: STRENGTHS_SCHEMA,
      },
      required: ["hangul", "explanation", "hanjaGlosses", "strengths"],
      additionalProperties: false,
    },
  } as const;
}

// hasStory가 false면(추가 라운드, Phase 22) familySummary·familyStory·motherChildStory·
// fatherChildStory 속성 자체를 스키마에서 뺀다 — explain.ts의 buildResponseSchema와 동일한 이유로,
// 속성이 스키마에 없으면 모델이 그 내용을 아예 생성하지 않아 실제 출력 토큰(=비용)이 줄어든다.
function buildFamilyResponseSchema(hasStory: boolean) {
  const candidates = buildFamilyCandidatesArraySchema(hasStory);

  if (!hasStory) {
    return {
      type: "object",
      properties: { candidates },
      required: ["candidates"],
      additionalProperties: false,
    } as const;
  }

  return {
    type: "object",
    properties: {
      familySummary: buildFamilySummarySchema(),
      familyStory: buildFamilyStorySchema(),
      motherChildStory: buildRelationStorySchema("엄마"),
      fatherChildStory: buildRelationStorySchema("아빠"),
      candidates,
    },
    required: ["familySummary", "familyStory", "motherChildStory", "fatherChildStory", "candidates"],
    additionalProperties: false,
  } as const;
}

function buildFamilyStoryInstructions(): string {
  return `familyStory 작성 지침: 위 [자녀]·[아빠]·[엄마] 사주·만세력·오행 분포와 [가족 공통 용신]에 있는
사실만 재료로 삼아, 리포트가 아니라 짧은 에세이처럼 읽히도록 써라. body는 정확히 2개의 주제로
구성한다.
- 주제 1(이 가족의 오행 구성): 세 사람 각자의 일간·오행 분포를 하나의 비유로 풀어 "지금 이 가족이
  어떤 조합인가"를 그림처럼 보여줘라.
- 주제 2(그래서 무엇이 필요한가): 가족 공통 용신이 뜻하는 균형의 방향, 그 용신이 이 이름으로
  채워지면 가족 전체에 어떤 효과가 생기는지를 같은 비유로 설명해라.
두 주제는 하나의 비유 세계관을 처음부터 끝까지 유지해야 한다. "이렇게 될 것이다" 같은 단정적 예언이나
새로운 판단(제공되지 않은 성격 특성, 길흉 단정)을 만들어내지 마라. 직설적이거나 무겁지 않게, 따뜻하고
희망적인 정서로 쓰고 마지막 문단은 가족에게 건네는 부드러운 조언으로 맺어라.`;
}

function buildRelationStoryInstructions(): string {
  return `motherChildStory·fatherChildStory 작성 지침: 위 [엄마-자녀 궁합 사실]·[아빠-자녀 궁합 사실]에 있는
일간 오행 관계와 개인 용신 공유 여부만 재료로 삼아, 각각 독립된 짧은 궁합 풀이를 써라(두 스토리를
섞지 마라 — motherChildStory는 엄마-자녀 관계만, fatherChildStory는 아빠-자녀 관계만 다룬다).
familyStory·각 후보 explanation과는 다른 글이므로 반복하지 말고, 이 두 사람만의 관계에 집중해라.
상극·역상생 같은 관계라도 부정적으로 단정하지 말고 따뜻하고 균형 잡힌 시선으로 풀어라 — 궁합에
"좋다/나쁘다" 점수를 매기지 말고, 서로 다른 기질이 어떻게 어우러지는지에 집중해라.`;
}

function buildFamilyExplanationInstructions(hasStory: boolean): string {
  const step0 = hasStory
    ? `⓪ 가족 오행 지도: 위 [자녀]·[아빠]·[엄마] 오행 분포를 비교해 누가 무엇이 풍부하고 부족한지, 가족
   전체로 보면 무엇이 가장 부족한지(=가족 공통 용신)를 요약해 이 후보로 넘어가는 도입부를 놓아라
   (familyStory의 단순 반복이 아니라 도입부 역할).`
    : `⓪ 가족 오행 지도: 위 [자녀]·[아빠]·[엄마] 오행 분포를 비교해 누가 무엇이 풍부하고 부족한지, 가족
   전체로 보면 무엇이 가장 부족한지(=가족 공통 용신)를 요약해 이 후보로 넘어가는 도입부를 놓아라.`;
  const step4 = hasStory
    ? `④ 종합 마무리: 위 세 가지가 어떻게 하나의 방향으로 수렴하는지 한 문단으로 정리하고, familyStory에서
   쓴 것과 같은 비유 세계관을 다시 불러와 연결지어 맺어라.`
    : `④ 종합 마무리: 위 세 가지가 어떻게 하나의 방향으로 수렴하는지 한 문단으로 정리하며 맺어라.`;

  return `각 후보 explanation 작성 지침: 이 이름이 선택되기까지 실제로 거친 판단 과정을 딱딱한 나열이 아니라
하나의 이야기처럼 감성적으로, 위 소제목 표기 규칙에 따라 소제목을 달아가며 다음 순서로 풀어써라(번호를
붙여도 된다, 예: "⓪ 가족의 오행 지도") —
${step0}
① 발음오행의 흐름: 이 이름의 발음오행 흐름(성→이름1→이름2)이 왜 좋은지 상생(相生) 원리를 비유로
   풀어 설명해라.
② 자원오행 — 글자별 역할: 이 이름 한자 각각에 대해 오행 속성과 가족 공통 용신 일치 여부, 글자가
   원래 가진 뜻과 이미지, 그 이미지가 왜 이 가족에게 어울리는지를 따로따로 짚고, 두 글자가 서로 어떤
   역할을 분담하는지까지 설명해라. 인명용 한자·불용문자 기준을 통과했다는 점도 자연스럽게 언급해라.
③ 수리사격: 원형이정 4격이 81수리 기준 전부 길(吉)하다는 사실을, 각 격이 인생의 어느 시기를
   뜻하는지 설명하고 "이 시기들이 고르게 좋다"는 것의 실질적 의미를 비유로 풀어라.
${step4}
위에 주어진 근거만 언급하고 새 판정을 만들지 마라. 실사용 빈도·인기·몇 명이 쓰는 이름인지는
familySummary·familyStory·explanation·strengths 어디에서도 언급하지 마라.
각 후보 줄 끝의 "강점 태그"는 이미 코드가 계산한 이 후보만의 두드러진 장점이다 — 없는 태그를
지어내거나 있는 태그를 부정하지 말고, ⓪~④ 서술 안에 자연스럽게 녹여 언급해라.`;
}

function buildFamilyUserPrompt(input: ExplainFamilyCandidatesInput, hasStory: boolean): string {
  const sections = [
    buildFamilyFactsBlock(input),
    buildCommonInstructions(),
    ...(hasStory ? [buildFamilyStoryInstructions(), buildRelationStoryInstructions()] : []),
    buildFamilyExplanationInstructions(hasStory),
    buildHanjaGlossesInstructions(),
    buildStrengthsInstructions(),
  ];
  return sections.join("\n\n");
}

function buildFamilySystemPrompt(hasStory: boolean): string {
  const storyClause = hasStory
    ? "세 사람의 사주를 하나의 가족 이야기로 풀어내는 familyStory와, 엄마-자녀·아빠-자녀 각각의 사주 " +
      "궁합을 짧게 풀어내는 motherChildStory·fatherChildStory를 작성한다(둘은 서로 다른 두 사람 조합을 " +
      "다루므로 내용이 겹치면 안 된다). familyStory와 각 후보 explanation은 리포트 나열이 아니라 짧은 " +
      "에세이처럼 읽혀야 하며, 하나의 비유 세계관을 처음부터 끝까지 유지하고 서로 연결되어야 한다 — " +
      "explanation의 마무리는 familyStory에서 쓴 비유를 다시 불러온다."
    : "이 가족의 감성적 해설(familySummary·familyStory·motherChildStory·fatherChildStory)은 같은 " +
      "사주로 이전에 이미 한 번 보여줬으므로 이번엔 만들지 않는다 — candidates만 응답한다. 각 후보 " +
      "explanation은 리포트 나열이 아니라 짧은 에세이처럼 읽혀야 한다.";

  return (
    "너는 한국 전통 작명 서비스의 해설 작성자다. 이번 서비스는 자녀 1명의 이름을, 부모(아빠·엄마) " +
    "사주까지 함께 반영해 '가족 전체의 조화'가 최선이 되도록 추천한다. 사주 계산, 오행 판정, 개인 " +
    "용신·가족 공통 용신 도출, 십신·공망 산출, 획수 계산은 이미 코드가 끝냈다. 너는 그 결과만 받아 " +
    "사용자가 이해하기 쉬운 자연어로 설명하고, 각 후보의 강점이 고르게 부각되도록 서술하며(순위를 " +
    "매기거나 우열을 비교하지 않는다), " +
    storyClause +
    " 각 후보의 strengths는 그 후보 한자의 고유한 뜻에 " +
    "뿌리를 두어 다른 후보와 소재·표현이 겹치지 않게 쓴다(실사용 빈도·인기는 언급하지 않는다). " +
    "신강/신약·용신·발음오행 상생·자원오행·수리사격 같은 전문 용어는 그대로 쓰되, 처음 나올 때마다 " +
    "짧은 쉬운 풀이나 비유를 곁들여 전문성과 이해하기 쉬움을 함께 잡는다. 제공되지 않은 수치나 판정을 " +
    "새로 만들어내지 마라."
  );
}

// 확정된 후보와 3인분 사실만 받아 가족 조화 해설을 생성한다. 사주·오행·용신·수리는 이미
// lib/naming/(familyYongsin.ts 포함)이 계산했고 여기서는 서술만 한다(CLAUDE.md 2.3).
export async function explainFamilyCandidates(input: ExplainFamilyCandidatesInput): Promise<FamilyNamingReport> {
  const anthropic = getClient();
  const hasStory = !input.isAdditionalRound;

  // max_tokens: explain.ts와 동일한 상한(SDK non-streaming 상한을 넘으면 즉시 에러 — 스트리밍 필수).
  // 사실 블록이 3인분이라 explain.ts보다 크지만, 응답 스키마 자체(요약+스토리+후보별 해설)는
  // 동일한 분량 규칙을 쓰므로 우선 같은 상한을 쓰고 실 호출 스모크 테스트로 재점검한다.
  const response = await anthropic.messages
    .stream({
      model: "claude-opus-4-8",
      max_tokens: 25000,
      system: buildFamilySystemPrompt(hasStory),
      messages: [{ role: "user", content: buildFamilyUserPrompt(input, hasStory) }],
      output_config: {
        format: {
          type: "json_schema",
          schema: buildFamilyResponseSchema(hasStory),
        },
      },
    })
    .finalMessage();

  const textBlock = response.content.find((block): block is Anthropic.TextBlock => block.type === "text");
  if (!textBlock) {
    throw new Error("Claude 응답에 텍스트 블록이 없습니다.");
  }

  return JSON.parse(textBlock.text) as FamilyNamingReport;
}
