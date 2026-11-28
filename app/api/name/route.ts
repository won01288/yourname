// CLAUDE.md 8.2 — saju → db → naming 순서로 호출하는 파이프라인 조립 지점. 계산 로직 없음.
// LLM 호출(해설·큐레이션)은 후보가 확정된 뒤, 이 파이프라인 바깥에서만 붙인다 (CLAUDE.md 2.3, 5장 Phase 5).
//
// Phase 23(CLAUDE.md 0.8) — 이 라우트는 이제 "선택한 이름의 레포트 생성"만 한다. 후보는 새로
// 생성하지 않고 무료 미리보기(/api/name/preview)가 저장해 둔 naming_preview.candidates에서
// 선택한 이름만 골라 LLM에 넘긴다. 생년월일시도 클라이언트 입력이 아니라 미리보기에 저장된
// 값으로 재계산한다 — 결제·입력·후보가 previewId 하나에 묶인다.

import { NextResponse } from "next/server";
import { explainCandidates } from "@/lib/llm/explain";
import type { Candidate } from "@/lib/naming/types";
import type { CandidateCount } from "@/lib/naming/config";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { getNamingPreview, recordNamingPreviewReport, saveNamingResult } from "@/lib/db-auth";
import { claimPaymentOrder, linkPaymentOrderToNamingResult, revertPaymentOrderToPaid } from "@/lib/db-payment";
import { isAdminFreeNamingSelection } from "@/lib/payment/config";
import { parseSelectionPayload, validateSelection } from "@/app/lib/naming-selection";
import type { NameRequestPayload, NamingInputPayload } from "@/app/lib/name-client";
import { computeSajuContext, resolveSurname } from "./_pipeline";

export async function POST(request: Request) {
  // 로그인 베타 — 프리미엄 작명은 로그인 필수. 가장 비싼 단계(LLM 호출)는 물론 DB 조회조차 하기
  // 전에 막는다. 클라이언트의 사전 모달은 UX일 뿐이고, 이 401이 실제 보안 경계다.
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  const selection = parseSelectionPayload(body);
  const rawOrderId = (body as { orderId?: unknown }).orderId;
  if (!selection || (rawOrderId !== undefined && typeof rawOrderId !== "number")) {
    return NextResponse.json(
      { error: "previewId(숫자)와 selectedHangul(문자열 배열)이 필요하며, orderId는 숫자여야 합니다." },
      { status: 400 }
    );
  }
  const orderId = rawOrderId as number | undefined;

  // 아래는 전부 무료로 재시도 가능한 검증(DB 읽기만 함)이라 결제 소비 이전에 끝낸다.
  const preview = await getNamingPreview(selection.previewId, currentUser.id);
  if (!preview) {
    return NextResponse.json({ error: "추천 목록을 찾을 수 없습니다. 처음부터 다시 시도해 주세요." }, { status: 404 });
  }
  const storedCandidates = JSON.parse(preview.candidates) as Candidate[];
  const validation = validateSelection(
    selection.selectedHangul,
    storedCandidates.map((c) => c.hangul),
    preview.reportedHangul
  );
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const selectedCount = validation.selected.length;

  const input = JSON.parse(preview.requestPayload) as NamingInputPayload;
  const surnameResult = await resolveSurname(input.surnameHangul, input.surnameHanja);
  if (!surnameResult.ok) {
    return NextResponse.json({ error: surnameResult.error }, { status: 400 });
  }
  const surname = surnameResult.surname;

  // 관리자 무료 테스트(0.8) — 관리자가 3개 이하를 선택하면 결제 없이 생성한다. 이 서버 조건이
  // 실제 강제이고, 클라이언트(NamePreviewSelector)는 같은 함수로 결제 모달을 건너뛰는 UX일 뿐이다.
  const isFreeAdminTier = isAdminFreeNamingSelection(isAdminUser(currentUser), selectedCount);

  // 결제(CLAUDE.md 0.4) — 가장 비싼 단계(LLM 호출) 진입 직전에만 결제를 소비한다. 이 주문이
  // 이 유저·이 개수로 결제 완료(paid) 상태인지 원자적으로 확인하며 동시에 소비 처리한다.
  if (!isFreeAdminTier) {
    if (typeof orderId !== "number") {
      return NextResponse.json({ error: "orderId가 필요합니다." }, { status: 400 });
    }
    // selectedCount는 validateSelection이 1~NAMING_SELECTION_MAX(10)로 보장한다 — CandidateCount(1~10) 범위.
    const claimed = await claimPaymentOrder(orderId, currentUser.id, selectedCount as CandidateCount);
    if (!claimed) {
      return NextResponse.json(
        { error: "유효하지 않거나 이미 사용된 결제입니다.", code: "PAYMENT_REQUIRED" },
        { status: 402 }
      );
    }
  }

  const { saju, elementDistribution, yongsin, manseryeok } = await computeSajuContext(input);

  // 미리보기에서 보여준 순서를 그대로 유지하며 선택한 이름만 남긴다(재생성·재셔플 없음).
  const selectedSet = new Set(validation.selected);
  const candidates = storedCandidates.filter((c) => selectedSet.has(c.hangul));

  // 같은 미리보기(또는 이어진 과거 세션)에서 이미 레포트를 받았다면 추가 라운드다 —
  // summary·사주풀이(sajuStory)를 다시 생성하지 않는다(0.6, LLM 비용 절감).
  const sessionRootId = preview.rootNamingResultId;
  const isAdditionalRound = sessionRootId !== null;

  let report = null;
  try {
    report = await explainCandidates({
      saju,
      elementDistribution,
      yongsin,
      manseryeok,
      surname,
      candidates,
      isAdditionalRound,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // LLM 호출 실패로 사용자가 결과를 못 받게 됐으니, 이미 소비 처리한 주문을 paid로 되돌려 같은
    // orderId로 재시도할 수 있게 한다(재결제를 요구하지 않는다).
    if (!isFreeAdminTier && typeof orderId === "number") {
      await revertPaymentOrderToPaid(orderId).catch((revertErr) => {
        console.error("결제 소비 되돌리기 실패:", revertErr);
      });
    }
    return NextResponse.json({ error: `해설 생성 중 오류가 발생했습니다: ${message}` }, { status: 502 });
  }

  const responseBody = {
    saju,
    elementDistribution,
    yongsin,
    manseryeok,
    surname,
    candidates,
    report,
    previewId: preview.id,
    isAdditionalRound,
  };

  // naming_result.request_payload — 마이페이지·관리자 화면이 생년월일시 표시에 읽으므로 입력값을
  // 그대로 포함하고, 이 레포트가 어느 미리보기의 어떤 선택이었는지도 함께 남긴다.
  const storedRequest: NameRequestPayload = {
    ...input,
    previewId: preview.id,
    selectedHangul: validation.selected,
    ...(typeof orderId === "number" && !isFreeAdminTier ? { orderId } : {}),
  };

  // best-effort 저장 — 이미 비용을 지불해 생성된 LLM 결과를 저장 실패 때문에 사용자가 못 받는
  // 일이 없도록, 저장이 실패해도 정상 응답은 그대로 반환한다.
  let namingResultId: number | null = null;
  try {
    namingResultId = await saveNamingResult(currentUser.id, storedRequest, responseBody, sessionRootId);
    await recordNamingPreviewReport(
      preview.id,
      currentUser.id,
      [...preview.reportedHangul, ...validation.selected],
      namingResultId
    ).catch((err) => {
      console.error("naming_preview 레포트 기록 실패:", err);
    });
    if (!isFreeAdminTier && typeof orderId === "number") {
      await linkPaymentOrderToNamingResult(orderId, namingResultId).catch((err) => {
        console.error("payment_order ↔ naming_result 연결 실패:", err);
      });
    }
  } catch (err) {
    console.error("naming_result 저장 실패:", err);
  }

  return NextResponse.json({ ...responseBody, namingResultId });
}
