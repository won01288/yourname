// CLAUDE.md 8.2 — 가족 조화 작명 서비스(0.7). app/api/name/route.ts와 정확히 같은 구조를 3인
// 버전으로 따른다: saju → db → naming(familyYongsin + candidates) → llm 순서로 호출하는 파이프라인
// 조립 지점. 계산 로직 없음. LLM 호출은 후보가 확정된 뒤, 파이프라인 바깥에서만 붙인다(2.3, 8.2).

import { NextResponse } from "next/server";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";
import { getSaju, type BirthInput } from "@/lib/saju";
import { getSurnameByHangul, getEligibleHanjaPool, getAllNumerology81, getGivenNamesByGender } from "@/lib/db";
import { aggregateElements } from "@/lib/naming/elements";
import { deriveYongsin } from "@/lib/naming/yongsin";
import { deriveFamilyYongsin, analyzeParentChildRelation } from "@/lib/naming/familyYongsin";
import { buildManseryeok } from "@/lib/naming/manseryeok";
import { buildCandidatesDetailed } from "@/lib/naming/candidates";
import { CANDIDATE_COUNT_OPTIONS, DEFAULT_CANDIDATE_COUNT, type CandidateCount } from "@/lib/naming/config";
import { explainFamilyCandidates, type FamilyMemberFacts } from "@/lib/llm/explainFamily";
import { shuffleArray } from "@/app/lib/shuffle";
import type { Gender } from "@/lib/naming/types";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { saveFamilyNamingResult, resolveFamilySessionRootId, getFamilySessionResults } from "@/lib/db-family";
import { claimPaymentOrder, linkPaymentOrderToResult, revertPaymentOrderToPaid } from "@/lib/db-payment";
import {
  ADMIN_FREE_TIER_CANDIDATE_COUNT,
  MORE_CANDIDATE_COUNT_MAX,
  MORE_CANDIDATE_COUNT_MIN,
} from "@/lib/payment/config";
import type { FamilyNameApiResult, FamilyMemberResult } from "@/app/lib/family-name-client";

interface FamilyNameRequestBody {
  child: BirthInput;
  father: BirthInput;
  mother: BirthInput;
  surnameHangul: string;
  /** 같은 한글 성에 한자가 여럿일 때 특정 (예: "정" → 鄭/丁). 생략 시 여럿이면 400. */
  surnameHanja?: string;
  /** 자녀 성별 — given_name 후보 풀 선택에만 쓰인다. 부모 성별은 입력받지 않는다(사주 계산에
   * 성별을 쓰지 않는다는 기존 원칙, CLAUDE.md 3.7). */
  gender: Gender;
  /** 최초 결제면 3/5/10 세트만, "같은 사주로 더 추천받기"(parentFamilyNamingResultId 존재, Phase 22)면
   * 1~10 사이 아무 정수나 허용한다 — app/api/name/route.ts의 isValidCandidateCount와 동일한 원칙. */
  candidateCount?: number;
  /** 결제 — candidateCount만큼 생성할 권리를 산 payment_order.id(product_type='family_naming'). */
  orderId?: number;
  /** "같은 사주로 더 추천받기"(Phase 22). 이 값을 그대로 신뢰하지 않고 소유권·세션 루트를
   * 서버가 재계산한다(resolveFamilySessionRootId). 생략하면 새 세션(최초 생성)으로 취급한다. */
  parentFamilyNamingResultId?: number;
}

// app/api/name/route.ts의 isValidCandidateCount와 동일한 원칙(Phase 22) — 더 추천받기면 1~10,
// 최초 결제면 3/5/10만 허용한다.
function isValidCandidateCount(candidateCount: number, isMoreMode: boolean): boolean {
  if (isMoreMode) {
    return (
      Number.isInteger(candidateCount) &&
      candidateCount >= MORE_CANDIDATE_COUNT_MIN &&
      candidateCount <= MORE_CANDIDATE_COUNT_MAX
    );
  }
  return (CANDIDATE_COUNT_OPTIONS as readonly number[]).includes(candidateCount);
}

function isValidBirthInputObject(value: unknown): value is BirthInput {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<BirthInput>;
  return (
    typeof v.year === "number" &&
    typeof v.month === "number" &&
    typeof v.day === "number" &&
    typeof v.hour === "number" &&
    typeof v.minute === "number" &&
    typeof v.isLunar === "boolean"
  );
}

function isValidBirthInput(body: Partial<FamilyNameRequestBody>): body is FamilyNameRequestBody {
  return (
    isValidBirthInputObject(body.child) &&
    isValidBirthInputObject(body.father) &&
    isValidBirthInputObject(body.mother) &&
    typeof body.surnameHangul === "string" &&
    body.surnameHangul.length > 0 &&
    (body.gender === "M" || body.gender === "F") &&
    (body.candidateCount === undefined ||
      isValidCandidateCount(body.candidateCount, body.parentFamilyNamingResultId !== undefined)) &&
    (body.orderId === undefined || typeof body.orderId === "number") &&
    (body.parentFamilyNamingResultId === undefined || typeof body.parentFamilyNamingResultId === "number")
  );
}

export async function POST(request: Request) {
  if (!FAMILY_NAMING_ENABLED) {
    return NextResponse.json({ error: "현재 제공하지 않는 서비스입니다.", code: "SERVICE_DISABLED" }, { status: 404 });
  }
  // 로그인 베타 — 가족 조화 작명도 프리미엄 작명과 동일하게 로그인 필수. DB 조회조차 하기 전에
  // 막아 미인증 요청이 어떤 비용도 유발하지 않게 한다.
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: Partial<FamilyNameRequestBody>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  if (!isValidBirthInput(body)) {
    return NextResponse.json(
      {
        error:
          "필수 필드가 누락되었습니다. child/father/mother 각각에 year/month/day/hour/minute/isLunar를, " +
          `surnameHangul/gender(M 또는 F)를 확인하고, candidateCount를 지정했다면 parentFamilyNamingResultId 없이는 ` +
          `${CANDIDATE_COUNT_OPTIONS.join("/")} 중 하나인지, parentFamilyNamingResultId와 함께라면 ` +
          `${MORE_CANDIDATE_COUNT_MIN}~${MORE_CANDIDATE_COUNT_MAX} 사이 정수인지, orderId를 지정했다면 숫자인지 확인하세요.`,
      },
      { status: 400 }
    );
  }

  const candidateCount: CandidateCount = (body.candidateCount as CandidateCount | undefined) ?? DEFAULT_CANDIDATE_COUNT;
  // isAdminUser(currentUser)는 관리자 무료 테스트 티어 판정 전용 — /naming과 동일한 조건(0.4)을
  // 가족 서비스에도 그대로 적용해, 관리자는 나머지 파이프라인을 결제 없이 반복 검증할 수 있다.
  const isFreeAdminTier = isAdminUser(currentUser) && candidateCount === ADMIN_FREE_TIER_CANDIDATE_COUNT;

  // 자녀 성씨만 조회한다 — 부모 성씨는 계산에 쓰이지 않는다(범위 최소화, CLAUDE.md 0.7).
  const surnameOptions = await getSurnameByHangul(body.surnameHangul);
  if (surnameOptions.length === 0) {
    return NextResponse.json({ error: `등록되지 않은 성씨입니다: ${body.surnameHangul}` }, { status: 400 });
  }

  const surname = body.surnameHanja
    ? surnameOptions.find((s) => s.hanja === body.surnameHanja)
    : surnameOptions.length === 1
      ? surnameOptions[0]
      : undefined;

  if (!surname) {
    return NextResponse.json(
      {
        error: `성씨 "${body.surnameHangul}"에 해당하는 한자가 여럿입니다. surnameHanja로 특정해 주세요.`,
        options: surnameOptions.map((s) => s.hanja),
      },
      { status: 400 }
    );
  }

  // "같은 사주로 더 추천받기"(Phase 22) — 무료로 재시도 가능한 검증(DB 읽기만 함)이라 결제 소비
  // (claimPaymentOrder) 이전에 끝낸다. app/api/name/route.ts와 동일한 원칙 — parentFamilyNamingResultId를
  // 그대로 신뢰하지 않고 소유권·만료·세션 루트를 서버가 재계산한다.
  let sessionRootId: number | null = null;
  let excludeHangul: Set<string> | undefined;

  if (body.parentFamilyNamingResultId !== undefined) {
    sessionRootId = await resolveFamilySessionRootId(body.parentFamilyNamingResultId, currentUser.id);
    if (sessionRootId === null) {
      return NextResponse.json({ error: "더 추천받기 대상 결과를 찾을 수 없습니다." }, { status: 404 });
    }

    const sessionRows = await getFamilySessionResults(sessionRootId, currentUser.id);
    const rootRow = sessionRows.find((row) => row.id === sessionRootId);
    if (!rootRow) {
      // 루트 행이 30일 만료로 먼저 사라진 드문 경우 — 세션을 이어갈 근거(원본 입력값)가 없다.
      return NextResponse.json({ error: "더 추천받기 대상 결과를 찾을 수 없습니다." }, { status: 404 });
    }

    // 같은 사주 세션인지 정합성 확인 — 위저드에서 뒤로 가 입력을 바꾼 뒤 제출하는 드문 경우 방지.
    // 세 사람(자녀·아빠·엄마) 전부 원본과 동일해야 같은 세션으로 인정한다.
    const rootPayload = JSON.parse(rootRow.requestPayload) as FamilyNameRequestBody;
    const sameBirthInput = (a: BirthInput, b: BirthInput) =>
      a.year === b.year &&
      a.month === b.month &&
      a.day === b.day &&
      a.hour === b.hour &&
      a.minute === b.minute &&
      a.isLunar === b.isLunar &&
      (a.isLeapMonth ?? false) === (b.isLeapMonth ?? false);
    const sameSaju =
      sameBirthInput(rootPayload.child, body.child) &&
      sameBirthInput(rootPayload.father, body.father) &&
      sameBirthInput(rootPayload.mother, body.mother) &&
      rootPayload.surnameHangul === body.surnameHangul &&
      rootPayload.gender === body.gender;
    if (!sameSaju) {
      return NextResponse.json({ error: "같은 사주로만 추가 추천을 받을 수 있습니다." }, { status: 400 });
    }

    excludeHangul = new Set(
      sessionRows.flatMap((row) => (JSON.parse(row.result) as FamilyNameApiResult).candidates.map((c) => c.hangul))
    );
  }

  // 결제(CLAUDE.md 0.4·0.7) — 무료로 재시도 가능한 입력 검증을 전부 통과한 뒤, 가장 비싼 단계
  // (DB 풀 조회·LLM 호출) 진입 직전에만 결제를 소비한다. product_type='family_naming'으로 claim해
  // 프리미엄 작명(naming) 주문을 가족 서비스가 소비하는 것을 막는다(payment_order 테이블 공유,
  // lib/db-payment.ts 참고).
  if (!isFreeAdminTier) {
    if (typeof body.orderId !== "number") {
      return NextResponse.json({ error: "orderId가 필요합니다." }, { status: 400 });
    }
    const claimed = await claimPaymentOrder(body.orderId, currentUser.id, candidateCount, "family_naming");
    if (!claimed) {
      return NextResponse.json(
        { error: "유효하지 않거나 이미 사용된 결제입니다.", code: "PAYMENT_REQUIRED" },
        { status: 402 }
      );
    }
  }

  // 3인분 사주 계산 — getSaju/aggregateElements/deriveYongsin/buildManseryeok 전부 순수 함수라
  // 병렬 호출에 안전하다(lib/saju.ts·lib/naming/ 상태 공유 없음).
  const [childSaju, fatherSaju, motherSaju] = await Promise.all([
    getSaju(body.child),
    getSaju(body.father),
    getSaju(body.mother),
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

  // "가족 공통 용신"(CLAUDE.md 3.11) — 부모 2명+자녀의 오행분포를 가중 종합해, 실제 이름 후보
  // 생성에 쓰일 단일 용신/오행분포를 도출한다. candidates.ts는 이 값을 "누구 것인지" 모른 채
  // 그대로 소비한다(무수정 재사용).
  const familyYongsin = deriveFamilyYongsin(childSaju, fatherSaju, motherSaju);

  // 엄마-자녀·아빠-자녀 사주 궁합(CLAUDE.md 3.11 확장) — 일간 오행 관계 + 개인 용신 공유를
  // 결정적으로 계산해 LLM 사주풀이(motherChildStory/fatherChildStory)의 재료로 전달한다.
  const motherChildRelation = analyzeParentChildRelation("엄마", motherSaju, motherYongsin, childSaju, childYongsin);
  const fatherChildRelation = analyzeParentChildRelation("아빠", fatherSaju, fatherYongsin, childSaju, childYongsin);

  const oppositeGender: Gender = body.gender === "M" ? "F" : "M";
  const [hanjaPool, numerologyTable, curatedGivenNames, oppositeGenderGivenNames] = await Promise.all([
    getEligibleHanjaPool(),
    getAllNumerology81(),
    getGivenNamesByGender(body.gender),
    getGivenNamesByGender(oppositeGender),
  ]);
  const oppositeGenderFrequency = new Map(oppositeGenderGivenNames.map((n) => [n.hangul, n.frequency]));

  const { candidates: builtCandidates, poolSize } = buildCandidatesDetailed({
    surnameStroke: surname.strokeOriginal,
    surnameElement: surname.initialElement,
    yongsin: familyYongsin.yongsin,
    distribution: familyYongsin.familyDistribution,
    hanjaPool,
    numerologyTable,
    curatedGivenNames,
    candidateCount,
    oppositeGenderFrequency,
    excludeHangul,
  });

  // Phase 8 원칙(CLAUDE.md 3.6)과 동일 — 순위를 매기지 않으므로 화면에 보여줄 순서만 무작위화한다.
  const candidates = shuffleArray(builtCandidates);

  // "같은 사주로 더 추천받기"(Phase 22) — 추가 라운드면 familySummary·familyStory·motherChildStory·
  // fatherChildStory를 다시 생성하지 않는다(explain.ts의 isAdditionalRound와 동일한 LLM 비용 최소화
  // 원칙, lib/llm/explainFamily.ts).
  const isAdditionalRound = body.parentFamilyNamingResultId !== undefined;

  let report = null;
  if (candidates.length > 0) {
    const memberFacts = (
      role: FamilyMemberFacts["role"],
      label: FamilyMemberFacts["label"],
      saju: typeof childSaju,
      manseryeok: typeof childManseryeok,
      distribution: typeof childDistribution,
      yongsin: typeof childYongsin
    ): FamilyMemberFacts => ({ role, label, saju, manseryeok, distribution, yongsin });

    try {
      report = await explainFamilyCandidates({
        child: memberFacts("child", "자녀", childSaju, childManseryeok, childDistribution, childYongsin),
        father: memberFacts("father", "아빠", fatherSaju, fatherManseryeok, fatherDistribution, fatherYongsin),
        mother: memberFacts("mother", "엄마", motherSaju, motherManseryeok, motherDistribution, motherYongsin),
        familyYongsin,
        motherChildRelation,
        fatherChildRelation,
        surname,
        candidates,
        isAdditionalRound,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // 결제(CLAUDE.md 0.4) — LLM 호출 실패로 사용자가 결과를 못 받게 됐으니, 이미 소비 처리한
      // 주문을 paid로 되돌려 같은 orderId로 재시도할 수 있게 한다.
      if (!isFreeAdminTier && typeof body.orderId === "number") {
        await revertPaymentOrderToPaid(body.orderId).catch((revertErr) => {
          console.error("결제 소비 되돌리기 실패:", revertErr);
        });
      }
      return NextResponse.json({ error: `해설 생성 중 오류가 발생했습니다: ${message}` }, { status: 502 });
    }
  }

  const toMemberResult = (
    saju: typeof childSaju,
    manseryeok: typeof childManseryeok,
    distribution: typeof childDistribution,
    yongsin: typeof childYongsin
  ): FamilyMemberResult => ({ saju, manseryeok, elementDistribution: distribution, yongsin });

  // "같은 사주로 더 추천받기"(Phase 22) — 이번 라운드가 끝난 뒤에도 아직 받을 수 있는 이름이 몇 개
  // 남았는지를 생성 시점 스냅샷으로 저장한다. poolSize는 exclude(이미 이 세션에서 나온 이름 제외) +
  // 게이트(총점 90) 적용 후 전체 통과 풀 크기이므로, 이번에 실제로 뽑힌 candidates 개수를 빼면
  // "다음 라운드에 뽑을 수 있는 잔여 개수"가 된다(app/api/name/route.ts와 동일한 계산).
  const moreAvailableCount = poolSize - candidates.length;

  const responseBody: FamilyNameApiResult = {
    child: toMemberResult(childSaju, childManseryeok, childDistribution, childYongsin),
    father: toMemberResult(fatherSaju, fatherManseryeok, fatherDistribution, fatherYongsin),
    mother: toMemberResult(motherSaju, motherManseryeok, motherDistribution, motherYongsin),
    familyYongsin,
    surname,
    candidates,
    report,
    moreAvailableCount,
    isAdditionalRound,
  };

  // best-effort 저장 — 이미 비용을 지불해 생성된 LLM 결과를 저장 실패 때문에 사용자가 못 받는
  // 일이 없도록, 저장이 실패해도 정상 응답은 그대로 반환한다(30일 재조회, CLAUDE.md 0.7).
  let familyNamingResultId: number | null = null;
  try {
    familyNamingResultId = await saveFamilyNamingResult(currentUser.id, body, responseBody, sessionRootId);
    if (!isFreeAdminTier && typeof body.orderId === "number") {
      await linkPaymentOrderToResult(body.orderId, familyNamingResultId, "family_naming").catch((err) => {
        console.error("payment_order ↔ family_naming_result 연결 실패:", err);
      });
    }
  } catch (err) {
    console.error("family_naming_result 저장 실패:", err);
  }

  return NextResponse.json({ ...responseBody, familyNamingResultId });
}
