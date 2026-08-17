// CLAUDE.md 8.2 — Phase 5: LLM 설명 계층. saju → db → naming 파이프라인 바깥, 후보가 확정된 뒤에만 호출한다 (2.3, 8.2).
// lib/naming/의 반대 방향으로만 import한다: 여기서 naming의 타입을 가져다 쓰되, naming은 이 파일을 절대 import하지 않는다.
// 여기서는 이미 코드가 계산·검증한 사실(용신, 오행 분포, 후보 획수·발음오행, 강점 태그)만 Claude에 전달해 해설을 받는다.
// Phase 8(2026.7.27) — 순위(rank)는 더 이상 요청·반환하지 않는다(CLAUDE.md 3.6 "순위 폐지" 결정,
// 앞쪽 후보에 선택이 몰리는 편향을 막기 위함). 대신 candidates.ts가 계산한 highlights(강점 태그)를
// 그대로 전달해 해설이 그 사실과 어긋나지 않게 한다.
// 사주를 세우거나 오행/수리/용신을 판정하지 않는다 — 새 수치나 판정을 만들어내지 않도록 프롬프트로 명시한다 (2.3 역할 경계).
// Phase 16(CLAUDE.md 0.6, 2026.8.6) — "같은 사주로 더 추천받기" 추가 라운드에서는 summary·sajuStory를
// 생성하지 않는다(isAdditionalRound=true). 이미 최초 라운드에서 한 번 보여준 사주 해설을 매 라운드
// 반복 생성하는 것은 LLM 비용 낭비이고(2.3의 "이미 확정된 사실만 서술" 범위에도 새로 추가되는 게
// 없다), 화면도 추가된 후보 설명만 필요하다는 사용자 요청에 따른 것이다. candidates[].explanation도
// sajuStory를 전제하지 않는 독립형 버전으로 작성하도록 스키마·프롬프트 모두 분기한다.

import Anthropic from "@anthropic-ai/sdk";
import type { Candidate, ElementDistribution, Manseryeok, Saju, Surname, YongsinResult } from "@/lib/naming/types";
import { ELEMENT_DISTRIBUTION_TOTAL } from "@/lib/naming/config";

let client: Anthropic | null = null;

// export: lib/llm/explainFamily.ts(가족 조화 작명, CLAUDE.md 0.7)가 같은 재시도 설정의 클라이언트를
// 공유한다 — 두 파일이 각자 인스턴스화하면 설정(maxRetries)이 갈릴 위험이 있다(8.3).
export function getClient(): Anthropic {
  // 2026.7.30 — Anthropic 콘솔 로그로 확인된 순간적 5xx(토큰 집계조차 없이 즉시 실패)가 SDK 기본
  // maxRetries(2)로도 다 소진돼 사용자에게 노출된 사례가 있어, 재시도 횟수를 늘렸다(SDK가 5xx/429에
  // 자동으로 지수 백오프 재시도).
  if (!client) client = new Anthropic({ maxRetries: 4 });
  return client;
}

export interface HanjaGloss {
  char: string;
  /** 옥편식 훈(한 단어), 예: "법". DB의 영어 뜻풀이(Unihan)를 근거로 번역한 것 — 새 뜻을 만들지 않는다. */
  hun: string;
  /** 한글 뜻풀이 한 문장, 예: "규칙과 법도를 뜻하는 글자". */
  meaningKo: string;
}

export interface NamingReport {
  /** "같은 사주로 더 추천받기"(CLAUDE.md 0.6) 추가 라운드에는 없다 — 이미 최초 라운드에서 한 번
   * 보여준 요약을 매 라운드 다시 만들지 않는다(LLM 비용 최소화). */
  summary?: string;
  /** 위와 같은 이유로 추가 라운드에는 없다. */
  sajuStory?: {
    title: string;
    body: string;
  };
  candidates: Array<{
    hangul: string;
    explanation: string;
    hanjaGlosses: HanjaGloss[];
    /** 이 후보만의 강점 짧은 구절 3개. 한자 뜻 기반이라 후보마다 소재가 달라야 한다 (아래 스키마 설명 참고). */
    strengths: string[];
  }>;
}

export interface ExplainCandidatesInput {
  saju: Saju;
  elementDistribution: ElementDistribution;
  yongsin: YongsinResult;
  manseryeok: Manseryeok;
  surname: Surname;
  candidates: Candidate[];
  /** CLAUDE.md 0.6 — "같은 사주로 더 추천받기" 추가 라운드면 true. summary·sajuStory를 생성하지
   * 않고(스키마에서 아예 제외), candidates[].explanation도 sajuStory를 참조하지 않는 독립형
   * 구조로 작성하게 한다. 생략(기본 false)이면 기존과 동일하게 전부 생성한다. */
  isAdditionalRound?: boolean;
}

// export: explainFamily.ts가 후보 한자 훈/뜻풀이 스키마를 그대로 재사용한다(후보 자체의 성격은
// 가족 모드에서도 동일하므로 새로 정의하지 않는다, 8.3).
export const HANJA_GLOSSES_SCHEMA = {
  type: "array",
  description: "이 후보 이름 한자 각각의 훈(한 단어)과 한글 뜻풀이. hanja 배열과 같은 순서로 채운다.",
  items: {
    type: "object",
    properties: {
      char: { type: "string" },
      hun: {
        type: "string",
        description: "옥편식 훈 한 단어 (예: '법', '오얏'). 아래 제공된 영어 뜻풀이를 근거로 번역한다.",
      },
      meaningKo: {
        type: "string",
        description: "한글 뜻풀이 한 문장 (예: '규칙과 법도를 뜻하는 글자'). 영어 뜻풀이를 자연스러운 한국어로 옮긴다.",
      },
    },
    required: ["char", "hun", "meaningKo"],
    additionalProperties: false,
  },
} as const;

// export 이유는 HANJA_GLOSSES_SCHEMA와 동일.
export const STRENGTHS_SCHEMA = {
  type: "array",
  description:
    "이 후보만의 강점을 짧은 구절 정확히 3개로 표현한 배열. 각 구절은 6~18자 내외의 짧은 " +
    "어구(완결된 문장이 아니어도 됨)이며, 이 후보 한자 각각이 가진 고유한 뜻(아래 [이름 후보] " +
    "목록의 뜻풀이)과 그 뜻이 이 사주·용신과 만나는 지점을 최우선 재료로 삼는다. 발음오행 상생·4격 전부 " +
    "길격처럼 이번 배치의 모든 후보가 공통으로 가진 사실은 다시 쓰지 마라(다른 곳에서 이미 " +
    "다룬다) — 이 후보에만 해당하는 특징 위주로 써라. 아래 [이름 후보] 목록에 있는 다른 후보들과 " +
    "소재·표현이 겹치지 않게 하라(여러 후보에 '균형 잡힌'·'조화로운' 같은 같은 형용사를 반복해서 " +
    "쓰지 마라). 실사용 빈도·인기·몇 명이 쓰는 이름인지는 절대 언급하지 마라.",
  items: { type: "string" },
} as const;

// candidates[].explanation 스키마 설명 — hasStory(=isAdditionalRound가 아님)에 따라 sajuStory를
// 전제하는 문구(①/⑤ 단계, 소제목 안내)만 달라지고 나머지 구조(②~④)는 동일하다.
function buildExplanationDescription(hasStory: boolean): string {
  const subtitleClause = hasStory
    ? "이 소제목들은 sajuStory와 달리 번호를 붙여도 된다"
    : "이 소제목들은 번호를 붙여도 된다";
  const step1 = hasStory
    ? "① 사주 결핍 요약 — sajuStory에서 나온 결핍(부족한 오행)을 한 번 더 짧게 환기해 다리를 놓는다(반복이 아니라 이 후보로 넘어가는 도입부)."
    : "① 사주 결핍 요약 — 위 [오행 분포]·[신강/신약 및 용신]에 나온 이 사주의 부족한 오행을 짧게 환기해, 이 후보로 넘어가는 도입부를 놓는다.";
  const step5 = hasStory
    ? "⑤ 종합 마무리 — 위 네 가지(사주·소리·글자·숫자)가 어떻게 하나의 방향으로 수렴하는지 정리하고, sajuStory에서 쓴 것과 같은 비유 세계관을 다시 불러와 연결지어 맺는다."
    : "⑤ 종합 마무리 — 위 네 가지(사주·소리·글자·숫자)가 어떻게 하나의 방향으로 수렴하는지 정리하며 맺는다.";

  return (
    "이 후보를 추천하는 이유를 다음 5단계 구조로, 기존 5~7문장 요약형보다 훨씬 길고 " +
    "촘촘하게(단계마다 최소 한 문단 이상) 풀어 쓴다. 각 단계는 '**소제목**' 형태로 단독 줄에 쓴 " +
    `소제목으로 시작하며(빈 줄로 앞뒤 문단과 구분), ${subtitleClause}` +
    `(예: '① 사주의 결핍을 다시 보면'). ${step1} ` +
    "② 발음오행의 흐름 — 이름 소리를 오행으로 바꿨을 때 왜 좋은 흐름인지 상생(相生, 木生火·火生土 " +
    "등 오행이 서로를 낳아주는 관계) 원리를 비유로 풀어 설명한다. ③ 자원오행 — 이름을 이루는 한자 " +
    "각각에 대해 오행 속성과 용신 일치 여부, 글자가 원래 가진 뜻과 이미지, 그 이미지가 왜 이 " +
    "사주에 어울리는지를 따로따로 설명하고, 두 글자가 서로 어떤 역할을 분담하는지(예: 뿌리 담당 " +
    "vs 개화 담당)까지 짚는다 — 두 글자를 뭉뚱그려 설명하지 않는다. ④ 수리사격 — 원형이정 네 " +
    "숫자를 단순 나열하지 말고 각각이 인생의 어느 시기를 뜻하는지 설명한 뒤, 그 네 시기가 고르게 " +
    `좋다는 것이 실질적으로 어떤 의미인지 비유로 풀어 쓴다. ${step5} ` +
    "인명용 한자·불용문자 필터를 통과했다는 사실은 ③ 안에서 자연스럽게 한 번 언급한다. 전문 용어는 " +
    "그대로 쓰되 매번 쉬운 풀이나 비유를 곁들인다. 위에 주어진 근거만 언급하고 새 판정을 만들지 않는다."
  );
}

function buildCandidatesArraySchema(hasStory: boolean) {
  return {
    type: "array",
    items: {
      type: "object",
      properties: {
        hangul: { type: "string" },
        explanation: { type: "string", description: buildExplanationDescription(hasStory) },
        hanjaGlosses: HANJA_GLOSSES_SCHEMA,
        strengths: STRENGTHS_SCHEMA,
      },
      required: ["hangul", "explanation", "hanjaGlosses", "strengths"],
      additionalProperties: false,
    },
  };
}

// CLAUDE.md 0.6 — hasStory가 false면 summary·sajuStory 속성 자체를 스키마에서 뺀다(선택적 필드로
// 두지 않음). json_schema 출력 강제 특성상, 속성이 스키마에 없으면 모델이 그 내용을 아예 생성하지
// 않아 실제 출력 토큰(=비용)이 줄어든다 — 단순히 화면에서 숨기는 것과는 다르다.
function buildResponseSchema(hasStory: boolean) {
  const candidates = buildCandidatesArraySchema(hasStory);

  if (!hasStory) {
    return {
      type: "object",
      properties: { candidates },
      required: ["candidates"],
      additionalProperties: false,
    };
  }

  return {
    type: "object",
    properties: {
      summary: {
        type: "string",
        description:
          "사주와 용신에 대한 2~3문장 요약 설명. 전문 용어(신강/신약·용신 등)는 그대로 쓰되 짧은 풀이를 곁들인다.",
      },
      sajuStory: {
        type: "object",
        description:
          "이 사람의 사주를 감성적·은유적으로 풀어내는 해설. 점술적 단정(운명 예언)이 아니라, 이미 주어진 사실을 " +
          "비유로 표현하는 정서적 글쓰기다.",
        properties: {
          title: {
            type: "string",
            description: "이 사주의 인상을 압축한 은유적 소제목 한 줄 (예: '화려한 네온사인 뒤에 숨겨진 차가운 겨울바다')",
          },
          body: {
            type: "string",
            description:
              "에세이처럼 읽히는 감성 해설. 정확히 2개의 주제로 구성하며, 분량은 한 주제당 소제목 + 2~3개 문단 " +
              "수준(전체적으로 기존 3~5문단짜리 해설의 약 2배 분량)으로 길게 쓴다. 각 주제는 '**소제목**' 형태로 " +
              "단독 줄에 쓴 소제목으로 시작하고(앞뒤로 빈 줄 한 줄씩 두어 다른 문단과 구분), 소제목은 번호나 " +
              "'① ...' 같은 설명체가 아니라 이 사주를 관통하는 은유를 그대로 담은 대화체 문구여야 한다 " +
              "(예: '넘실대는 물 위, 홀로 뜬 태양'). 첫 번째 주제는 일간과 오행 분포를 하나의 비유로 풀어 " +
              "'지금 이 사람이 어떤 상태인가'를 그림처럼 보여주고, 두 번째 주제는 신강/신약과 용신이 왜 " +
              "필요한지, 그것이 채워지면 어떤 효과가 생기는지를 설명한다. 두 주제 모두 하나의 비유 세계관 " +
              "(예: 태양·불·물·나무 중 하나를 골라 처음부터 끝까지 유지)을 공유해야 하며 중간에 비유가 바뀌면 " +
              "안 된다. 전문용어(일간·신강/신약·용신 등)는 등장 직후 쉬운 말로 바로 풀이한다. 마지막 문단은 " +
              "당사자에게 건네는 따뜻한 조언으로 맺는다.",
          },
        },
        required: ["title", "body"],
        additionalProperties: false,
      },
      candidates,
    },
    required: ["summary", "sajuStory", "candidates"],
    additionalProperties: false,
  };
}

// 오행 분포(총합 8)를 화면(ElementDistributionChart)과 동일한 반올림 % 값으로 변환 — LLM에는
// 원값(예: 2.40) 대신 이 값만 노출해, 사주풀이 산문에 "2.40" 같은 생수치가 등장하지 않게 한다.
// export: explainFamily.ts도 3인분 오행 분포를 같은 방식으로 % 변환해야 한다(8.3).
export function elementPercent(value: number): number {
  return Math.round((value / ELEMENT_DISTRIBUTION_TOTAL) * 100);
}

// 만세력 표 4주를 "연주 甲(비견)子(정재) [공망] / ..." 형태의 한 줄로 요약한다.
// export: explainFamily.ts가 3인분 만세력에 동일한 형식을 재사용한다(8.3).
export function buildManseryeokLine(manseryeok: Manseryeok): string {
  const pillarLine = (label: string, pillar: Manseryeok["year"]) =>
    `${label} ${pillar.stem.hanja}(${pillar.stem.tenGod})${pillar.branch.hanja}(${pillar.branch.tenGod})` +
    `${pillar.branch.isVoid ? " [공망]" : ""}`;

  return [
    pillarLine("연주", manseryeok.year),
    pillarLine("월주", manseryeok.month),
    pillarLine("일주", manseryeok.day),
    pillarLine("시주", manseryeok.hour),
  ].join(" / ");
}

// 이름 후보 목록을 "1. 성이름 — 한자(뜻, 원획, 자원오행) ... / 수리 .../ 발음오행 흐름 .../ 강점 태그: ..."
// 형태로 나열한다. 후보 자체의 성격(한자·수리·발음오행·강점 태그)은 가족 모드에서도 동일하므로
// export해 explainFamily.ts와 공유한다(8.3) — surname.hanja + candidates만 있으면 되므로 시그니처를
// input 전체가 아니라 이 둘만 받도록 좁혔다.
export function buildCandidateLines(surname: Surname, candidates: Candidate[]): string {
  return candidates
    .map((c, i) => {
      const hanjaDetail = c.hanja
        .map((h) => `${h.char}(${h.meaning ?? "뜻풀이 없음"}, 원획 ${h.strokeOriginal}, 자원오행 ${h.element ?? "미배속"})`)
        .join(" ");
      const highlightDetail = c.highlights
        .filter((h) => h.key !== "frequency")
        .map((h) => h.label)
        .join(" / ");
      return `${i + 1}. ${surname.hanja}${c.hangul} — ${hanjaDetail} / 수리(원형이정) ${c.numerologyNumbers.join("-")} / 발음오행 흐름 ${c.phoneticElements.join("→")} / 강점 태그: ${highlightDetail}`;
    })
    .join("\n");
}

// 두 모드가 공유하는 "이미 계산된 사실" 블록 — [사주]부터 [이름 후보]까지.
function buildFactsBlock(input: ExplainCandidatesInput): string {
  const { saju, elementDistribution, yongsin, manseryeok, surname, candidates } = input;

  const manseryeokLines = buildManseryeokLine(manseryeok);
  const candidateLines = buildCandidateLines(surname, candidates);

  return `다음은 이미 코드로 계산·검증이 끝난 사실이다. 이 사실만 근거로 삼아 해설을 작성하라. 새로운 획수·오행·용신을 스스로 판단하지 마라.

[사주]
연주 ${saju.year.stem}${saju.year.branch} / 월주 ${saju.month.stem}${saju.month.branch} / 일주 ${saju.day.stem}${saju.day.branch} / 시주 ${saju.hour.stem}${saju.hour.branch}

[만세력 상세 — 십신(十神)·공망(空亡)]
${manseryeokLines}
(괄호는 일간 ${saju.day.stem} 기준 십신. [공망]이 붙은 지지는 이 사주의 공망에 해당한다.)

[오행 분포 (비율, 반올림 %)]
木 ${elementPercent(elementDistribution.木)}% 火 ${elementPercent(elementDistribution.火)}% 土 ${elementPercent(elementDistribution.土)}% 金 ${elementPercent(elementDistribution.金)}% 水 ${elementPercent(elementDistribution.水)}%
(오행 분포를 숫자로 언급할 때는 반드시 위 %만 써라 — "2.40"처럼 지장간 가중치 합산 원값을 그대로 쓰지 마라.)

[신강/신약 및 용신]
${yongsin.strength} — 용신: ${yongsin.yongsin.join("·")}
판정 근거: ${yongsin.reason}

[성씨]
${surname.hangul}(${surname.hanja}), 원획 ${surname.strokeOriginal}, 초성 발음오행 ${surname.initialElement}

[이름 후보 ${candidates.length}개]
${candidateLines}
`;
}

// 두 모드가 공유하는 공통 표기 규칙 — 오행 한자(음) 병기, 전문용어 순화, 소제목 표기.
// export: explainFamily.ts도 동일한 표기 규칙을 따라야 한다(CLAUDE.md 3.9 규칙 자체가 서비스와
// 무관하게 항상 같으므로, 새로 쓰지 않고 재사용한다, 8.3).
export function buildCommonInstructions(): string {
  return `표기 규칙: summary·sajuStory·explanation 어디서든 오행(木火土金水)을 언급할 때는 한자만 단독으로 쓰지 말고
반드시 "한자(한글음)" 형태로 써라. 예: "水(수)의 기운이 강하다", "용신인 火(화)·土(토)를 보완한다".

용어 설명 원칙 (summary·sajuStory·explanation 공통): 사주 작명 용어(신강/신약, 용신, 십신, 발음오행 상생,
자원오행, 수리사격/원형이정 등)는 전문성이 느껴지도록 용어 자체는 그대로 쓴다. 다만 용어를 설명 없이 툭 던지지
말고, 그 용어가 처음 나오는 자리에 짧은 순화 표현이나 일상적인 비유를 괄호나 짧은 구절로 바로 붙여 뜻을
짐작할 수 있게 하라. 예시(그대로 베끼지 말고 문맥에 맞게 다르게 표현할 것):
- "신약(사주가 스스로를 지탱하는 힘이 살짝 부족하다는 뜻)"
- "용신(부족한 기운을 채워 균형을 잡아주는 오행, 이 아이에게는 火(화)·土(토))"
- "발음오행 상생(이름을 소리 내어 읽었을 때 오행 기운이 물 흐르듯 이어지는 것)"
- "자원오행(한자 자체에 담긴 오행 기운)"
- "수리사격/원형이정(이름 획수로 살피는 네 시기의 운 흐름)"
한 용어를 같은 글 안에서 여러 번 쓸 때는 처음 한 번만 풀어주고 이후엔 용어만 써도 된다. 풀이는 짧게(한 구절)
유지해 문장이 늘어지지 않게 하라.

소제목 표기 규칙 (sajuStory.body·각 후보 explanation 공통): 텍스트 중간에 소제목을 넣을 때는 반드시 그 소제목만
담은 줄을 "**소제목**"처럼 별표 두 개로 감싸 단독으로 쓰고, 앞뒤로 빈 줄을 하나씩 둬라(문단 구분과 같은 방식).
소제목 줄 안에는 다른 문장을 섞지 마라. 문단 구분은 항상 빈 줄(줄바꿈 두 번)로 하라.`;
}

function buildSajuStoryInstructions(): string {
  return `sajuStory 작성 지침: 위 [사주]·[만세력 상세]·[오행 분포]·[신강/신약 및 용신]에 있는 사실만 재료로 삼아, 리포트가
아니라 짧은 에세이처럼 읽히도록 써라. body는 정확히 2개의 주제로 구성한다.
- 주제 1(이 사람의 사주 구조): 일간의 오행과 성질, 두드러진 오행의 쏠림을 하나의 비유로 풀어 "지금 이 사람이
  어떤 상태인가"를 그림처럼 보여줘라. 눈에 띄는 십신 1~2개도 이 비유 안에 자연스럽게 녹여라.
- 주제 2(그래서 무엇이 필요한가): 신강/신약과 용신이 뜻하는 균형의 방향, 그 용신이 채워지면 어떤 효과가
  생기는지를 같은 비유로 설명해라.
두 주제는 하나의 비유 세계관(예: 태양·불·물·나무 중 하나)을 처음부터 끝까지 유지해야 하며, 각 주제는 위
소제목 표기 규칙에 따라 대화체·감성적인 소제목으로 시작하되 번호나 "① ..." 같은 설명체 제목은 쓰지 마라(예:
"넘실대는 물 위, 홀로 뜬 태양" / "이 태양에게 필요한 건, 작은 불씨 하나"). "이렇게 될 것이다" 같은 단정적
예언이나 새로운 판단(제공되지 않은 성격 특성, 길흉 단정)을 만들어내지 마라. 직설적이거나 무겁지 않게, 따뜻하고
희망적인 정서로 쓰고 마지막 문단은 당사자에게 건네는 부드러운 조언으로 맺어라.`;
}

// hasStory에 따라 ①/⑤ 단계 문구만 달라진다(sajuStory 참조 여부) — buildExplanationDescription과
// 같은 분기를 자유 서술 지침에서도 반복해 강조한다(기존 프롬프트가 스키마 설명과 자유 서술 지침을
// 이중으로 반복해 강제하던 방식 그대로 유지).
function buildExplanationInstructions(hasStory: boolean): string {
  const step1 = hasStory
    ? `① 사주 결핍 요약: sajuStory에서 나온 결핍(부족한 오행)을 한 번 더 짧게 환기해 이 후보로 넘어가는 다리를
   놓아라(반복이 아니라 도입부 역할).`
    : `① 사주 결핍 요약: 위 [오행 분포]·[신강/신약 및 용신]에 나온 이 사주의 부족한 오행을 짧게 환기해, 이 후보로
   넘어가는 도입부를 놓아라.`;
  const step5 = hasStory
    ? `⑤ 종합 마무리: 위 네 가지(사주·소리·글자·숫자)가 어떻게 하나의 방향으로 수렴하는지 한 문단으로 정리하고,
   sajuStory에서 쓴 것과 같은 비유 세계관을 다시 불러와 연결지어 맺어라.`
    : `⑤ 종합 마무리: 위 네 가지(사주·소리·글자·숫자)가 어떻게 하나의 방향으로 수렴하는지 한 문단으로 정리하며
   맺어라.`;

  return `각 후보 explanation 작성 지침: 이 이름이 선택되기까지 실제로 거친 판단 과정을 딱딱한 나열이 아니라 하나의
이야기처럼 감성적으로, 다음 5단계로 나눠 위 소제목 표기 규칙에 따라 소제목(이번엔 번호를 붙여도 된다, 예:
"① 사주의 결핍을 다시 보면")을 달아가며 풀어써라 —
${step1}
② 발음오행의 흐름: 이 이름의 발음오행 흐름(성→이름1→이름2)이 왜 좋은지, 상생(相生, 오행이 서로를 낳아주는
   관계) 원리를 비유로 풀어 설명해라.
③ 자원오행 — 글자별 역할: 이 이름 한자 각각에 대해 오행 속성과 용신 일치 여부, 글자가 원래 가진 뜻과 이미지,
   그 이미지가 왜 이 사주에 어울리는지를 따로따로 짚고, 두 글자가 서로 어떤 역할을 분담하는지(예: 뿌리 담당
   vs 개화 담당)까지 설명해라 — 뭉뚱그리지 마라. 이 이름이 인명용 한자·불용문자 기준을 통과해 실제로 쓸 수
   있는 글자라는 점도 이 안에서 자연스럽게 한 번 언급해라.
④ 수리사격: 원형이정 4격이 81수리 기준 전부 길(吉)하다는 사실을, 숫자 나열이 아니라 각 격이 인생의 어느
   시기를 뜻하는지 설명하고 "이 시기들이 고르게 좋다"는 것의 실질적 의미를 비유로 풀어라.
${step5}
위에 주어진 근거만 언급하고 새 판정을 만들지 마라. 실사용 빈도·인기·몇 명이 쓰는 이름인지는 summary·
sajuStory·explanation·strengths 어디에서도 언급하지 마라.
각 후보 줄 끝의 "강점 태그"는 이미 코드가 계산한 이 후보만의 두드러진 장점이다 — 없는 태그를 지어내거나
있는 태그를 부정하지 말고, ①~⑤ 서술 안에 자연스럽게 녹여 언급해라(태그를 그대로 나열하지는 마라).`;
}

// export 이유는 buildCommonInstructions와 동일.
export function buildHanjaGlossesInstructions(): string {
  return `hanjaGlosses 작성 지침: 각 후보 한자 옆에 제공된 영어 뜻풀이(Unihan 사전 뜻풀이)를 근거로, 그 글자를 옥편에서
찾았을 때 나올 법한 한 단어 훈(hun)과, 사용자가 읽을 한글 뜻풀이 한 문장(meaningKo)을 써라. 번역이지 새로운
뜻을 창작하는 것이 아니다 — 주어진 영어 뜻풀이의 범위를 벗어나지 마라.`;
}

// export 이유는 buildCommonInstructions와 동일.
export function buildStrengthsInstructions(): string {
  return `strengths 작성 지침: 이 후보만의 강점을 짧은 구절 정확히 3개로 써라(각 6~18자 내외, 완결된 문장이 아니어도
된다 — 태그에 가까운 짧은 어구). 이 후보의 한자 각각이 가진 고유한 뜻과 그 뜻이 이 사주·용신과 만나는
지점을 최우선 재료로 삼고, 발음오행 상생·4격 전부 길격처럼 이번 배치 후보 전원이 공통으로 가진 사실은
다시 쓰지 마라(다른 섹션에서 이미 보여준다). 위 [이름 후보] 목록에 있는 다른 후보들의 strengths와 소재·
표현이 겹치지 않게 하라 — 여러 후보에 같은 형용사(예: "균형 잡힌", "조화로운")를 반복해서 쓰지 마라.
실사용 빈도·인기·몇 명이 쓰는 이름인지는 절대 언급하지 마라.

이 서비스는 후보 간 순위를 매기지 않는다 — rank를 반환하지 말고, 모든 후보를 각자의 강점이 잘 드러나도록
동등한 비중으로 설명해라. 어느 후보가 "더 낫다"거나 "1순위"라는 식의 비교 우열 표현은 쓰지 마라.`;
}

function buildUserPrompt(input: ExplainCandidatesInput, hasStory: boolean): string {
  const sections = [
    buildFactsBlock(input),
    buildCommonInstructions(),
    ...(hasStory ? [buildSajuStoryInstructions()] : []),
    buildExplanationInstructions(hasStory),
    buildHanjaGlossesInstructions(),
    buildStrengthsInstructions(),
  ];
  return sections.join("\n\n");
}

function buildSystemPrompt(hasStory: boolean): string {
  const storyClause = hasStory
    ? "이 사람의 사주를 은유적이고 감성적인 톤으로 풀어 쓴 sajuStory를 작성한다. " +
      "sajuStory와 각 후보 explanation은 리포트 나열이 아니라 짧은 에세이처럼 읽혀야 하며, 하나의 비유 세계관을 " +
      "처음부터 끝까지 유지하고 서로 연결되어야 한다 — explanation의 마무리는 sajuStory에서 쓴 비유를 다시 " +
      "불러온다. 두 필드 모두 지정된 분량(사용자 메시지 참고)만큼 충분히 길게, 소제목은 항상 \"**소제목**\" " +
      "형태의 단독 줄로 써라."
    : "이 사주에 대한 감성적 해설(sajuStory)과 요약(summary)은 같은 사주로 이전에 이미 한 번 보여줬으므로 " +
      "이번엔 만들지 않는다 — candidates만 응답한다. 각 후보 explanation은 리포트 나열이 아니라 짧은 " +
      "에세이처럼 읽혀야 하며, 사용자 메시지에 지정된 분량만큼 충분히 길게, 소제목은 항상 \"**소제목**\" " +
      "형태의 단독 줄로 써라.";

  return (
    "너는 한국 전통 작명 서비스의 해설 작성자다. 사주 계산, 오행 판정, 용신 도출, 십신·공망 산출, 획수 계산은 " +
    "이미 코드가 끝냈다. 너는 그 결과만 받아 사용자가 이해하기 쉬운 자연어로 설명하고, 각 후보의 강점이 " +
    "고르게 부각되도록 서술하며(순위를 매기거나 우열을 비교하지 않는다), " +
    storyClause +
    " 각 후보의 strengths는 그 후보 한자의 고유한 뜻에 뿌리를 두어 다른 후보와 소재·표현이 겹치지 않게 쓴다" +
    "(실사용 빈도·인기는 언급하지 않는다). 신강/신약·용신·발음오행 상생·자원오행·수리사격 같은 전문 용어는 " +
    "그대로 쓰되, 처음 나올 때마다 짧은 쉬운 풀이나 비유를 곁들여 전문성과 이해하기 쉬움을 함께 잡는다. " +
    "제공되지 않은 수치나 판정을 새로 만들어내지 마라."
  );
}

// 확정된 후보와 근거만 받아 해설·순위 제안을 생성한다. 사주·오행·용신·수리는 이미 lib/naming/이 계산했고
// 여기서는 서술만 한다 (CLAUDE.md 2.3). 파이프라인(saju → db → naming) 바깥, 후보 확정 뒤에만 호출한다 (8.2).
export async function explainCandidates(input: ExplainCandidatesInput): Promise<NamingReport> {
  const anthropic = getClient();
  const hasStory = !input.isAdditionalRound;

  // max_tokens가 SDK의 non-streaming 상한(약 21,333, 128000 * 10분/60분)을 넘으면
  // anthropic.messages.create()가 요청도 보내지 않고 즉시 에러를 던진다 — 스트리밍 필수.
  const response = await anthropic.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 25000,
    system: buildSystemPrompt(hasStory),
    messages: [{ role: "user", content: buildUserPrompt(input, hasStory) }],
    output_config: {
      format: {
        type: "json_schema",
        schema: buildResponseSchema(hasStory),
      },
    },
  }).finalMessage();

  const textBlock = response.content.find((block): block is Anthropic.TextBlock => block.type === "text");
  if (!textBlock) {
    throw new Error("Claude 응답에 텍스트 블록이 없습니다.");
  }

  return JSON.parse(textBlock.text) as NamingReport;
}
