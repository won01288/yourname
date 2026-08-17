// 가족 조화 작명 소개 페이지(app/family-naming/about) 전용 정적 샘플 데이터.
// app/naming/about의 sample-data.ts와 동일한 원칙(CLAUDE.md 2.1) — 사주·오행분포·개인 용신·가족
// 공통 용신·만세력·부모-자녀 궁합 사실은 실제 lib/saju.ts·lib/naming/(elements·yongsin·familyYongsin·
// manseryeok)의 순수 함수를 그대로 실행해 얻은 값을 옮긴 것이다(DB/LLM 호출 없이 재현 가능 — 자녀
// 2024년 3월 12일 09:30, 아빠 1990년 7월 4일 06:00, 엄마 1992년 1월 19일 21:15, 전부 양력).
// 이름 후보(hanja/hanjaGlosses/strengths/explanation/familyStory 등 서술)는 실제 LLM 호출 없이
// 이 페이지 전용으로 손으로 작성한 예시다(sample-data.ts의 SAMPLE_CANDIDATES/SAMPLE_REPORT와 같은
// 성격 — 상품 소개용 예시이지 실제 요청·응답 스냅샷은 아니다).

import type { Candidate, Manseryeok, Saju, YongsinResult } from "@/lib/naming/types";
import type { FamilyYongsinResult, ParentChildRelation } from "@/lib/naming/familyYongsin";
import type { FamilyNamingReport } from "@/lib/llm/explainFamily";
import { hanja, pillar, SAMPLE_SURNAME } from "@/app/components/premium-about/sample-data";

export { SAMPLE_SURNAME };

export const SAMPLE_CHILD_BIRTH_LINE = "2024년 3월 12일 양력 09시 30분생";
export const SAMPLE_FATHER_BIRTH_LINE = "1990년 7월 4일 양력 06시 00분생";
export const SAMPLE_MOTHER_BIRTH_LINE = "1992년 1월 19일 양력 21시 15분생";

export const SAMPLE_CHILD_SAJU: Saju = {
  year: { stem: "甲", branch: "辰" },
  month: { stem: "丁", branch: "卯" },
  day: { stem: "乙", branch: "亥" },
  hour: { stem: "庚", branch: "辰" },
};

export const SAMPLE_FATHER_SAJU: Saju = {
  year: { stem: "庚", branch: "午" },
  month: { stem: "壬", branch: "午" },
  day: { stem: "庚", branch: "午" },
  hour: { stem: "己", branch: "卯" },
};

export const SAMPLE_MOTHER_SAJU: Saju = {
  year: { stem: "辛", branch: "未" },
  month: { stem: "辛", branch: "丑" },
  day: { stem: "甲", branch: "午" },
  hour: { stem: "甲", branch: "戌" },
};

// 자녀 개인 기준으로는 "신강"(스스로 넘치는 편)이지만, 가족 합성 분포로 보면 "신약"으로 뒤집힌다
// (아래 SAMPLE_FAMILY_YONGSIN 참고) — CLAUDE.md 3.11이 실측으로 검증한 바로 그 설계 의도를 그대로
// 보여주는 사례라 일부러 이 조합을 골랐다.
export const SAMPLE_CHILD_YONGSIN: YongsinResult = {
  strength: "신강",
  yongsin: ["火", "金"],
  reason:
    "일간(태어난 날의 천간, 乙)은 木(목) 오행이다. 사주 8글자 중 일간과 같은 오행인 비겁(比劫)과 " +
    "일간을 도와주는 오행인 인성(印星)의 힘을 합치면 전체의 61.9%로, 일간의 힘이 강한 편(신강)이다. " +
    "기운이 넘치는 사주이니 그 기운을 덜어내거나 눌러줄 火(화)·金(금) 오행을 개인 용신으로 삼는다.",
};

export const SAMPLE_FATHER_YONGSIN: YongsinResult = {
  strength: "신약",
  yongsin: ["土", "金"],
  reason:
    "일간(庚, 金) 기준 비겁·인성의 힘이 전체의 43.3%로 신약이다. 부족한 기운을 채워줄 土(토)·金(금) " +
    "오행을 개인 용신으로 삼는다.",
};

export const SAMPLE_MOTHER_YONGSIN: YongsinResult = {
  strength: "신약",
  yongsin: ["水", "木"],
  reason:
    "일간(甲, 木) 기준 비겁·인성의 힘이 전체의 26.7%로 신약이다. 부족한 기운을 채워줄 水(수)·木(목) " +
    "오행을 개인 용신으로 삼는다.",
};

export const SAMPLE_CHILD_MANSERYEOK: Manseryeok = {
  year: pillar(
    "년주",
    { hanja: "甲", reading: "갑", element: "木", tenGod: "겁재" },
    { hanja: "辰", reading: "진", element: "土", tenGod: "정재", isVoid: false },
    [
      { stem: "乙", reading: "을", element: "木", days: 9, tenGod: "비견", isMain: false },
      { stem: "癸", reading: "계", element: "水", days: 3, tenGod: "편인", isMain: false },
      { stem: "戊", reading: "무", element: "土", days: 18, tenGod: "정재", isMain: true },
    ]
  ),
  month: pillar(
    "월주",
    { hanja: "丁", reading: "정", element: "火", tenGod: "식신" },
    { hanja: "卯", reading: "묘", element: "木", tenGod: "비견", isVoid: false },
    [
      { stem: "甲", reading: "갑", element: "木", days: 10, tenGod: "겁재", isMain: false },
      { stem: "乙", reading: "을", element: "木", days: 20, tenGod: "비견", isMain: true },
    ]
  ),
  day: pillar(
    "일주",
    { hanja: "乙", reading: "을", element: "木", tenGod: "비견" },
    { hanja: "亥", reading: "해", element: "水", tenGod: "정인", isVoid: false },
    [
      { stem: "戊", reading: "무", element: "土", days: 7, tenGod: "정재", isMain: false },
      { stem: "甲", reading: "갑", element: "木", days: 7, tenGod: "겁재", isMain: false },
      { stem: "壬", reading: "임", element: "水", days: 16, tenGod: "정인", isMain: true },
    ]
  ),
  hour: pillar(
    "시주",
    { hanja: "庚", reading: "경", element: "金", tenGod: "정관" },
    { hanja: "辰", reading: "진", element: "土", tenGod: "정재", isVoid: false },
    [
      { stem: "乙", reading: "을", element: "木", days: 9, tenGod: "비견", isMain: false },
      { stem: "癸", reading: "계", element: "水", days: 3, tenGod: "편인", isMain: false },
      { stem: "戊", reading: "무", element: "土", days: 18, tenGod: "정재", isMain: true },
    ]
  ),
  voidBranches: ["申", "酉"],
};

export const SAMPLE_FATHER_MANSERYEOK: Manseryeok = {
  year: pillar(
    "년주",
    { hanja: "庚", reading: "경", element: "金", tenGod: "비견" },
    { hanja: "午", reading: "오", element: "火", tenGod: "정관", isVoid: false },
    [
      { stem: "丙", reading: "병", element: "火", days: 10, tenGod: "편관", isMain: false },
      { stem: "己", reading: "기", element: "土", days: 9, tenGod: "정인", isMain: false },
      { stem: "丁", reading: "정", element: "火", days: 11, tenGod: "정관", isMain: true },
    ]
  ),
  month: pillar(
    "월주",
    { hanja: "壬", reading: "임", element: "水", tenGod: "식신" },
    { hanja: "午", reading: "오", element: "火", tenGod: "정관", isVoid: false },
    [
      { stem: "丙", reading: "병", element: "火", days: 10, tenGod: "편관", isMain: false },
      { stem: "己", reading: "기", element: "土", days: 9, tenGod: "정인", isMain: false },
      { stem: "丁", reading: "정", element: "火", days: 11, tenGod: "정관", isMain: true },
    ]
  ),
  day: pillar(
    "일주",
    { hanja: "庚", reading: "경", element: "金", tenGod: "비견" },
    { hanja: "午", reading: "오", element: "火", tenGod: "정관", isVoid: false },
    [
      { stem: "丙", reading: "병", element: "火", days: 10, tenGod: "편관", isMain: false },
      { stem: "己", reading: "기", element: "土", days: 9, tenGod: "정인", isMain: false },
      { stem: "丁", reading: "정", element: "火", days: 11, tenGod: "정관", isMain: true },
    ]
  ),
  hour: pillar(
    "시주",
    { hanja: "己", reading: "기", element: "土", tenGod: "정인" },
    { hanja: "卯", reading: "묘", element: "木", tenGod: "정재", isVoid: false },
    [
      { stem: "甲", reading: "갑", element: "木", days: 10, tenGod: "편재", isMain: false },
      { stem: "乙", reading: "을", element: "木", days: 20, tenGod: "정재", isMain: true },
    ]
  ),
  voidBranches: ["戌", "亥"],
};

export const SAMPLE_MOTHER_MANSERYEOK: Manseryeok = {
  year: pillar(
    "년주",
    { hanja: "辛", reading: "신", element: "金", tenGod: "정관" },
    { hanja: "未", reading: "미", element: "土", tenGod: "정재", isVoid: false },
    [
      { stem: "丁", reading: "정", element: "火", days: 9, tenGod: "상관", isMain: false },
      { stem: "乙", reading: "을", element: "木", days: 3, tenGod: "겁재", isMain: false },
      { stem: "己", reading: "기", element: "土", days: 18, tenGod: "정재", isMain: true },
    ]
  ),
  month: pillar(
    "월주",
    { hanja: "辛", reading: "신", element: "金", tenGod: "정관" },
    { hanja: "丑", reading: "축", element: "土", tenGod: "정재", isVoid: false },
    [
      { stem: "癸", reading: "계", element: "水", days: 9, tenGod: "정인", isMain: false },
      { stem: "辛", reading: "신", element: "金", days: 3, tenGod: "정관", isMain: false },
      { stem: "己", reading: "기", element: "土", days: 18, tenGod: "정재", isMain: true },
    ]
  ),
  day: pillar(
    "일주",
    { hanja: "甲", reading: "갑", element: "木", tenGod: "비견" },
    { hanja: "午", reading: "오", element: "火", tenGod: "상관", isVoid: false },
    [
      { stem: "丙", reading: "병", element: "火", days: 10, tenGod: "식신", isMain: false },
      { stem: "己", reading: "기", element: "土", days: 9, tenGod: "정재", isMain: false },
      { stem: "丁", reading: "정", element: "火", days: 11, tenGod: "상관", isMain: true },
    ]
  ),
  hour: pillar(
    "시주",
    { hanja: "甲", reading: "갑", element: "木", tenGod: "비견" },
    { hanja: "戌", reading: "술", element: "土", tenGod: "편재", isVoid: false },
    [
      { stem: "辛", reading: "신", element: "金", days: 9, tenGod: "정관", isMain: false },
      { stem: "丁", reading: "정", element: "火", days: 3, tenGod: "상관", isMain: false },
      { stem: "戊", reading: "무", element: "土", days: 18, tenGod: "편재", isMain: true },
    ]
  ),
  voidBranches: ["辰", "巳"],
};

export const SAMPLE_FAMILY_YONGSIN: FamilyYongsinResult = {
  yongsin: ["水", "木"],
  strength: "신약",
  familyDistribution: { 木: 2.69, 火: 1.3, 土: 1.72, 金: 1.6, 水: 0.69 },
  childDistribution: { 木: 3.83, 火: 1, 土: 1.43, 金: 1, 水: 0.73 },
  fatherDistribution: { 木: 1, 火: 2.1, 土: 1.9, 金: 2, 水: 1 },
  motherDistribution: { 木: 2.1, 火: 1.1, 土: 2.1, 金: 2.4, 水: 0.3 },
  reason:
    "이 판정은 자녀 개인 사주가 아니라, 자녀 50%·아빠 25%·엄마 25% 가중치로 합산한 가족 전체 " +
    "오행분포를 기준으로 계산했다. 분류 기준(일간)은 이름의 주인인 자녀로 고정한다 — 자녀의 일간은 " +
    "木(목) 오행이다. 가족 합성 분포에서 비겁·인성의 힘을 합치면 전체의 48.7%로, 자녀 개인 기준(61.9%, " +
    "신강)과 달리 가족 전체로는 힘이 약한 편(신약)으로 뒤집힌다. 가족 전체로 보아 기운이 부족한 " +
    "쪽이니 그 기운을 채워줄 水(수)·木(목) 오행을 가족 공통 용신으로 삼는다.",
};

export const SAMPLE_MOTHER_CHILD_RELATION: ParentChildRelation = {
  parentLabel: "엄마",
  parentDayMasterElement: "木",
  childDayMasterElement: "木",
  dayMasterRelation: "비화",
  sharedYongsinElements: [],
};

export const SAMPLE_FATHER_CHILD_RELATION: ParentChildRelation = {
  parentLabel: "아빠",
  parentDayMasterElement: "金",
  childDayMasterElement: "木",
  dayMasterRelation: "상극",
  sharedYongsinElements: ["金"],
};

const HANJA_HA = hanja("河", "하", 9, "水", "水", "river", "물");
const HANJA_YUN = hanja("潤", "윤", 15, "水", "水", "moisten, enrich", "윤택할");
const HANJA_JAE = hanja("材", "재", 7, "木", "木", "timber, talent", "재목");
const HANJA_MIN = hanja("旼", "민", 8, null, "日", "warm and gentle", "화할");
const HANJA_YE = hanja("睿", "예", 14, null, "目", "wise, farsighted", "슬기");
const HANJA_JUN = hanja("俊", "준", 9, null, "人", "excellent, talented", "준걸");

export const SAMPLE_FAMILY_CANDIDATES: Candidate[] = [
  {
    hangul: "하윤",
    hanja: [HANJA_HA, HANJA_YUN],
    numerologyNumbers: [23, 24, 16, 22],
    phoneticElements: ["木", "土", "土"],
    frequency: 1802,
    highlights: [{ key: "wonhaeng", label: "이름 두 글자 모두 자원오행이 가족 공통 용신과 일치" }],
  },
  {
    hangul: "재민",
    hanja: [HANJA_JAE, HANJA_MIN],
    numerologyNumbers: [15, 15, 8, 16],
    phoneticElements: ["木", "木", "土"],
    frequency: 2350,
    highlights: [{ key: "wonhaeng", label: "이름 한 글자의 자원오행이 가족 공통 용신과 일치" }],
  },
  {
    hangul: "예준",
    hanja: [HANJA_YE, HANJA_JUN],
    numerologyNumbers: [23, 23, 17, 17],
    phoneticElements: ["木", "土", "金"],
    frequency: 3120,
    highlights: [{ key: "numerology", label: "수리사격(원형이정) 4격이 모두 길격" }],
  },
];

export const SAMPLE_FAMILY_REPORT: FamilyNamingReport & {
  familySummary: string;
  familyStory: { title: string; body: string };
  motherChildStory: { title: string; body: string };
  fatherChildStory: { title: string; body: string };
} = {
  familySummary:
    "자녀는 木(목) 일간이 사주 안에서 힘을 크게 받아 혼자 보면 신강(스스로 넘치는 힘이 강한 상태)이지만, " +
    "아빠(金 일간)·엄마(木 일간)의 사주까지 더한 가족 전체로 보면 오히려 신약(힘이 부족한 상태)으로 " +
    "뒤집힙니다. 그래서 이 가족의 공통 용신은 자녀 개인 용신(火·金)과는 다른 水(수)·木(목)입니다 — " +
    "가족 조화 작명은 이 지점을 그대로 반영해, 자녀 혼자만 봤을 때와는 다른 방향의 이름을 추천합니다.",
  familyStory: {
    title: "혼자일 땐 넘치던 나무, 가족과 서면 목마르다",
    body:
      "**혼자 설 땐 우거진 숲**\n\n" +
      "자녀의 사주만 놓고 보면 木(목)의 기운이 사방에서 힘을 보태는, 이미 무성하게 우거진 숲과 " +
      "같습니다. 스스로도 넘치는 생명력을 갖고 태어난 셈이지요.\n\n" +
      "**가족과 함께 서면, 목마른 숲**\n\n" +
      "하지만 아빠는 뜨거운 여름의 金(금), 엄마는 메마른 땅의 木(목) — 두 분 모두 물기가 부족한 " +
      "사주입니다. 세 사람을 한 그림에 놓으면, 무성한 숲도 정작 뿌리내릴 물이 부족해지는 셈입니다. " +
      "그래서 가족 전체로 보면 이 숲에게 필요한 건 스스로를 덜어내는 것이 아니라, 오히려 물과 " +
      "동료 나무를 더해 주는 것입니다.",
  },
  motherChildStory: {
    title: "같은 나이테를 가진 두 그루",
    body:
      "**나란히 자라는 두 나무**\n\n" +
      "엄마와 자녀는 둘 다 木(목) 일간이라, 서로 같은 결의 나이테를 가진 두 그루의 나무와 " +
      "같습니다. 겹치는 개인 용신은 없지만, 그만큼 서로를 있는 그대로 이해하기 쉬운 관계입니다. " +
      "한 그루가 조금 기울어도 다른 한 그루가 그 결을 자연스럽게 알아채고 곁을 지켜 줄 수 있습니다.",
  },
  fatherChildStory: {
    title: "쇠와 나무가 만나 다듬어지는 자리",
    body:
      "**부딪히며 다듬어지는 사이**\n\n" +
      "아빠는 金(금), 자녀는 木(목) — 쇠가 나무를 다듬는 상극(剋) 관계입니다. 하지만 상극은 " +
      "'맞지 않는다'는 뜻이 아니라, 도끼가 나무를 다듬어 결을 살리듯 서로가 서로를 단단하게 " +
      "만들어 주는 관계로도 읽을 수 있습니다. 개인 용신 중 金(금)이 겹쳐, 부딪히는 지점이 곧 " +
      "서로에게 힘을 보태는 지점이기도 합니다.",
  },
  candidates: [
    {
      hangul: "하윤",
      explanation:
        "**⓪ 가족의 오행 지도**\n\n" +
        "자녀 혼자로는 木(목)이 넘치는 신강 사주지만, 아빠(金)·엄마(木)까지 더한 가족 전체로 " +
        "보면 물기(水)가 가장 부족합니다. 河(강 하)와 潤(윤택할 윤) 두 글자 모두 자원오행이 " +
        "水(수)로, 가족에게 가장 필요한 물줄기를 이름 두 글자 모두에 정면으로 채워 줍니다.\n\n" +
        "**① 자원오행과 수리**\n\n" +
        "발음오행도 성씨에서 순하게 흐르고, 원형이정 네 자리 수리도 모두 길격입니다. 넘치는 " +
        "나무 한 그루가 아니라 물기를 머금은 강가의 나무처럼, 가족 전체의 균형을 정면으로 " +
        "채워 주는 이름입니다.",
      hanjaGlosses: [
        { char: "河", hun: "물", meaningKo: "끊임없이 흐르는 강물을 뜻하는 글자" },
        { char: "潤", hun: "윤택할", meaningKo: "메마르지 않고 촉촉하게 적셔 준다는 뜻의 글자" },
      ],
      strengths: ["가족에게 가장 부족한 水 기운을 두 글자 모두에서 채움", "河(강)처럼 끊임없이 이어지는 흐름", "潤(윤택함)이 더하는 여유로운 인상"],
    },
    {
      hangul: "재민",
      explanation:
        "**⓪ 가족의 오행 지도**\n\n" +
        "材(재목 재)는 자원오행이 木(목)으로 가족 공통 용신 중 보조 용신과 맞닿아 있어, 이미 " +
        "넉넉한 나무의 기운에 좋은 목재로 쓰일 결을 더합니다.\n\n" +
        "**① 자원오행과 수리**\n\n" +
        "旼(화할 민)은 자원오행 배속표 밖의 한자라 이 항목은 판단을 비워 두었지만, 발음오행과 " +
        "수리사격은 다른 후보와 마찬가지로 안정적입니다. 화려하기보다 단단하고 쓸모 있는 " +
        "인상을 주는 이름입니다.",
      hanjaGlosses: [
        { char: "材", hun: "재목", meaningKo: "좋은 재목이 될 나무, 또는 뛰어난 재능을 뜻하는 글자" },
        { char: "旼", hun: "화할", meaningKo: "성품이 온화하고 부드럽다는 뜻의 글자" },
      ],
      strengths: ["材(재목)가 가족 공통 용신 木을 정면으로 채움", "旼(화할)이 더하는 온화한 인상", "쓰임새 있고 단단한 어감"],
    },
    {
      hangul: "예준",
      explanation:
        "**⓪ 가족의 오행 지도**\n\n" +
        "睿(슬기 예)와 俊(준걸 준) 둘 다 자원오행 배속표 밖의 한자라, 세 후보 중 유일하게 이 " +
        "항목 자체를 평가하지 않습니다. 근거 없이 배속을 지어내지 않고 이 기준만 정직하게 " +
        "비워 둔다는 뜻입니다.\n\n" +
        "**① 발음오행과 수리**\n\n" +
        "대신 발음오행은 다른 후보와 마찬가지로 순하게 흐르고, 원형이정 네 자리 수리도 모두 " +
        "길격이며, 실제로 널리 쓰이는 친숙한 두 글자 조합입니다.",
      hanjaGlosses: [
        { char: "睿", hun: "슬기", meaningKo: "사리에 밝고 지혜롭다는 뜻의 글자" },
        { char: "俊", hun: "준걸", meaningKo: "재주와 지혜가 뛰어난 사람을 뜻하는 글자" },
      ],
      strengths: ["睿(슬기)와 俊(준걸)이 만나 총명한 인상", "자원오행은 비워 두되 판단을 지어내지 않는 정직함", "실제로 많이 쓰이는 친숙한 두 글자 조합"],
    },
  ],
};
