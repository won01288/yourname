// 프리미엄 작명 파이프라인 공통 조립부(CLAUDE.md 0.8, Phase 23). /api/name(레포트 생성)과
// /api/name/preview(무료 미리보기)가 같은 사주 계산·후보 생성을 써야 해서 route.ts에서 뽑아냈다
// (8.3 트리거 — 재사용이 실제로 필요해짐). 계산 로직은 여전히 lib/naming/에만 있고, 여기는
// saju → db → naming 순서로 호출하는 조립부일 뿐이다. LLM은 여기서 부르지 않는다(2.3).

import { getSaju } from "@/lib/saju";
import { getSurnameByHangul, getEligibleHanjaPool, getAllNumerology81, getGivenNamesByGender } from "@/lib/db";
import { aggregateElements } from "@/lib/naming/elements";
import { deriveYongsin } from "@/lib/naming/yongsin";
import { buildManseryeok } from "@/lib/naming/manseryeok";
import { buildCandidatesDetailed } from "@/lib/naming/candidates";
import type { CandidateCount } from "@/lib/naming/config";
import type { Candidate, Gender, Surname } from "@/lib/naming/types";
import { createNamingPreview, getNamingPreview, type NamingPreviewRow } from "@/lib/db-auth";
import { listExcludedHangulByUser } from "@/lib/db-name-feedback";
import { getNamingUnitPrice } from "@/lib/db-payment";
import { computeNamingPrice } from "@/lib/payment/config";
import { parseSelectionPayload, validateSelection, type NamingSelectionPayload } from "@/app/lib/naming-selection";
import { shuffleArray } from "@/app/lib/shuffle";
import type { NamingInputPayload, NamePreviewResult } from "@/app/lib/name-client";

/** 미리보기 한 번(최초·더보기)에 보여줄 후보 수. */
export const PREVIEW_BATCH_SIZE = 20;

/**
 * 더보기 한 번에 추가할 개수 — 지금 보이는 개수를 다음 20의 배수까지 채운다(0.9). 이름을 삭제해
 * 18개가 남았으면 22개를 더해 40개, 40개면 20개를 더해 60개가 되게 한다.
 */
export function loadMoreBatchSize(currentCount: number): number {
  const target = (Math.floor(currentCount / PREVIEW_BATCH_SIZE) + 1) * PREVIEW_BATCH_SIZE;
  return target - currentCount;
}

/** 이 사용자가 미리보기에서 삭제한 이름(사유 무관, 0.9) — 이후 모든 미리보기에서 제외한다. */
export async function getUserExcludedHangul(userId: number): Promise<string[]> {
  return listExcludedHangulByUser(userId);
}

export function isValidNamingInput(body: unknown): body is NamingInputPayload {
  if (!body || typeof body !== "object") return false;
  const b = body as Partial<NamingInputPayload>;
  return (
    typeof b.year === "number" &&
    typeof b.month === "number" &&
    typeof b.day === "number" &&
    typeof b.hour === "number" &&
    typeof b.minute === "number" &&
    typeof b.isLunar === "boolean" &&
    (b.isLeapMonth === undefined || typeof b.isLeapMonth === "boolean") &&
    typeof b.surnameHangul === "string" &&
    b.surnameHangul.length > 0 &&
    (b.surnameHanja === undefined || typeof b.surnameHanja === "string") &&
    (b.gender === "M" || b.gender === "F")
  );
}

/** 저장·재계산에 쓰는 입력값만 남긴다 — 클라이언트가 덧붙인 다른 필드를 DB에 그대로 넣지 않기 위함. */
export function pickNamingInput(input: NamingInputPayload): NamingInputPayload {
  return {
    year: input.year,
    month: input.month,
    day: input.day,
    hour: input.hour,
    minute: input.minute,
    isLunar: input.isLunar,
    ...(input.isLeapMonth !== undefined ? { isLeapMonth: input.isLeapMonth } : {}),
    surnameHangul: input.surnameHangul,
    ...(input.surnameHanja ? { surnameHanja: input.surnameHanja } : {}),
    gender: input.gender,
  };
}

export type SurnameResolution =
  | { ok: true; surname: Surname }
  | { ok: false; error: string; options?: string[] };

export async function resolveSurname(surnameHangul: string, surnameHanja?: string): Promise<SurnameResolution> {
  const surnameOptions = await getSurnameByHangul(surnameHangul);
  if (surnameOptions.length === 0) {
    return { ok: false, error: `등록되지 않은 성씨입니다: ${surnameHangul}` };
  }
  const surname = surnameHanja
    ? surnameOptions.find((s) => s.hanja === surnameHanja)
    : surnameOptions.length === 1
      ? surnameOptions[0]
      : undefined;
  if (!surname) {
    return {
      ok: false,
      error: `성씨 "${surnameHangul}"에 해당하는 한자가 여럿입니다. surnameHanja로 특정해 주세요.`,
      options: surnameOptions.map((s) => s.hanja),
    };
  }
  return { ok: true, surname };
}

export async function computeSajuContext(input: NamingInputPayload) {
  const saju = await getSaju(input);
  const elementDistribution = aggregateElements(saju);
  const yongsin = deriveYongsin(saju, elementDistribution);
  const manseryeok = buildManseryeok(saju);
  return { saju, elementDistribution, yongsin, manseryeok };
}

export type SajuContext = Awaited<ReturnType<typeof computeSajuContext>>;

/**
 * 입력값으로 새 미리보기를 만들어 저장한다. /api/name/preview(최초 생성)와 app/naming/page.tsx
 * (과거 결과의 "더 추천받기" → 미리보기로 전환, 0.8)가 공유한다.
 * @param opts.excludeHangul 과거 세션에서 이미 나온 이름(이어지는 미리보기에서 제외)
 * @param opts.rootNamingResultId 과거 세션 루트 — 이 미리보기로 만드는 레포트가 그 세션의 추가 라운드가 된다.
 */
export async function createPreviewForInput(
  userId: number,
  rawInput: NamingInputPayload,
  opts: { excludeHangul?: Set<string>; rootNamingResultId?: number | null } = {}
): Promise<{ ok: true; result: NamePreviewResult } | { ok: false; error: string; options?: string[] }> {
  const input = pickNamingInput(rawInput);
  const surnameResult = await resolveSurname(input.surnameHangul, input.surnameHanja);
  if (!surnameResult.ok) return surnameResult;
  // 성씨 한자가 하나뿐이라 생략된 경우에도, 재계산 시 같은 성씨로 확정되도록 한자를 함께 저장한다.
  const storedInput: NamingInputPayload = { ...input, surnameHanja: surnameResult.surname.hanja };

  const [context, userExcluded] = await Promise.all([
    computeSajuContext(storedInput),
    getUserExcludedHangul(userId),
  ]);
  const { candidates, poolSize } = await generateCandidates({
    surname: surnameResult.surname,
    gender: storedInput.gender,
    context,
    candidateCount: PREVIEW_BATCH_SIZE,
    excludeHangul: new Set([...(opts.excludeHangul ?? []), ...userExcluded]),
  });
  // 순위 폐지(3.6.1) — 점수순 그대로 보여주면 위치가 곧 순위가 되므로 섞는다.
  const shuffled = shuffleArray(candidates);
  const hasMore = poolSize - candidates.length > 0;
  const previewId = await createNamingPreview(userId, storedInput, shuffled, hasMore, opts.rootNamingResultId ?? null);

  return {
    ok: true,
    result: {
      previewId,
      yongsin: context.yongsin,
      surname: surnameResult.surname,
      candidates: shuffled,
      reportedHangul: [],
      hasMore,
    },
  };
}

export async function generateCandidates(params: {
  surname: Surname;
  gender: Gender;
  context: SajuContext;
  candidateCount: number;
  excludeHangul?: Set<string>;
}): Promise<{ candidates: Candidate[]; poolSize: number }> {
  const { surname, gender, context, candidateCount, excludeHangul } = params;
  const oppositeGender: Gender = gender === "M" ? "F" : "M";
  const [hanjaPool, numerologyTable, curatedGivenNames, oppositeGenderGivenNames] = await Promise.all([
    getEligibleHanjaPool(),
    getAllNumerology81(),
    getGivenNamesByGender(gender),
    getGivenNamesByGender(oppositeGender),
  ]);
  // CLAUDE.md 3.6.6(Phase 13) — 반대 성별 쪽에서 훨씬 더 흔한 이름을 후보에서 제외하기 위한 조회 맵.
  const oppositeGenderFrequency = new Map(oppositeGenderGivenNames.map((n) => [n.hangul, n.frequency]));

  return buildCandidatesDetailed({
    surnameStroke: surname.strokeOriginal,
    surnameElement: surname.initialElement,
    yongsin: context.yongsin.yongsin,
    distribution: context.elementDistribution,
    hanjaPool,
    numerologyTable,
    curatedGivenNames,
    // CandidateCount 타입(1~10)은 결제 개수용이다 — 미리보기는 20개씩 뽑으므로 캐스팅한다.
    // buildCandidatesDetailed 내부는 임의의 양의 정수로 동작한다(상위 비율 무작위 + 다양성 선택).
    candidateCount: candidateCount as CandidateCount,
    oppositeGenderFrequency,
    excludeHangul,
  });
}

/**
 * 결제 금액 산정(0.8) — 체크아웃·할인코드 미리보기가 공유한다. 미리보기 소유권·만료와 선택
 * 유효성(validateSelection, /api/name과 같은 기준)을 서버가 확인한 뒤 선택 개수 × DB 단가로
 * 계산한다. 클라이언트가 보낸 금액·개수는 신뢰하지 않는다.
 */
export async function priceNamingSelection(
  userId: number,
  rawPayload: unknown
): Promise<
  | { ok: true; selection: NamingSelectionPayload; selectedCount: number; price: number }
  | { ok: false; status: number; error: string }
> {
  const selection = parseSelectionPayload(rawPayload);
  if (!selection) {
    return { ok: false, status: 400, error: "previewId와 selectedHangul이 필요합니다." };
  }
  const preview = await getNamingPreview(selection.previewId, userId);
  if (!preview) {
    return { ok: false, status: 404, error: "추천 목록을 찾을 수 없습니다. 처음부터 다시 시도해 주세요." };
  }
  const storedCandidates = JSON.parse(preview.candidates) as Candidate[];
  const validation = validateSelection(
    selection.selectedHangul,
    storedCandidates.map((c) => c.hangul),
    preview.reportedHangul
  );
  if (!validation.ok) {
    return { ok: false, status: 400, error: validation.error };
  }
  const unitPrice = await getNamingUnitPrice();
  if (unitPrice === null) {
    return { ok: false, status: 500, error: "가격 정보를 찾을 수 없습니다." };
  }
  const selectedCount = validation.selected.length;
  return {
    ok: true,
    selection: { previewId: selection.previewId, selectedHangul: validation.selected },
    selectedCount,
    price: computeNamingPrice(selectedCount, unitPrice),
  };
}

/** 저장된 미리보기 행을 화면용 결과로 복원한다(app/naming/page.tsx의 ?preview=·결제 복귀 경로).
 * 용신·성씨는 저장하지 않고 입력값으로 재계산한다(결정적 계산이라 항상 같은 값, DB 조회 소량). */
export async function loadPreviewResult(row: NamingPreviewRow): Promise<NamePreviewResult | null> {
  const input = JSON.parse(row.requestPayload) as NamingInputPayload;
  const surnameResult = await resolveSurname(input.surnameHangul, input.surnameHanja);
  if (!surnameResult.ok) return null;
  const context = await computeSajuContext(input);
  return {
    previewId: row.id,
    yongsin: context.yongsin,
    surname: surnameResult.surname,
    candidates: JSON.parse(row.candidates) as Candidate[],
    reportedHangul: row.reportedHangul,
    hasMore: row.hasMore,
  };
}
