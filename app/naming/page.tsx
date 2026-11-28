import { redirect } from "next/navigation";
import NamingWizardClient, { type RestoredOrder } from "./NamingWizardClient";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { getInProgressNamingOrder, getPaymentOrderById } from "@/lib/db-payment";
import { resolveNamingSessionRootId, getNamingSessionResults, getNamingPreview } from "@/lib/db-auth";
import { createPreviewForInput, loadPreviewResult } from "@/app/api/name/_pipeline";
import { parseSelectionPayload } from "@/app/lib/naming-selection";
import type { NameApiResult, NamePreviewResult, NamingInputPayload } from "@/app/lib/name-client";

// 로그인 베타 — 위저드 화면 자체는 비로그인도 볼 수 있지만, 미리보기·레포트 생성은 로그인이
// 필요하다(app/api/name/preview·app/api/name의 401이 실제 강제). 여기서는 서버에서 로그인 여부와
// 복원할 상태를 확인해 클라이언트 위저드에 prop으로 내려준다.
//
// Phase 23(CLAUDE.md 0.8) — 복원 경로를 전부 서버에서 판단한다(클라이언트 sessionStorage에 의존하지
// 않으므로 결제 앱 왕복으로 탭/브라우저가 바뀌어도 동일하게 동작한다):
//   ?preview=N                    → 저장된 미리보기 선택 화면으로 바로 시작(새로고침·레포트에서 돌아오기)
//   ?orderId=N[&paymentReturn=1]  → 주문의 pending_payload({previewId, selectedHangul})로 선택 화면 +
//                                   선택 상태 복원. paymentReturn=1이고 paid면 클라이언트가 자동 제출한다.
//   ?more=1&parentId=N            → 과거 결과(미리보기 이전 방식)의 "더 추천받기" — 그 결과의 입력값으로
//                                   새 미리보기를 만들어(세션에서 이미 나온 이름 제외) ?preview=로 이동.
export default async function NamingPage({
  searchParams,
}: {
  searchParams: Promise<{ more?: string; parentId?: string; preview?: string; orderId?: string; paymentReturn?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;

  // 2026.8.5 — 결제까지 마치고 백그라운드에서 생성 중인 요청이 있으면 첫 페인트부터 로딩 화면만
  // 보이게 한다(가장 급한 상태라 다른 복원보다 우선).
  const inProgressOrder = user ? await getInProgressNamingOrder(user.id) : null;

  let initialPreview: NamePreviewResult | null = null;
  let initialSelection: string[] = [];
  let restoredOrder: RestoredOrder | null = null;

  if (user && !inProgressOrder) {
    // 과거 결과의 "더 추천받기" → 미리보기로 전환(0.8).
    const parentIdRaw = Number(params.parentId);
    if (params.more === "1" && Number.isInteger(parentIdRaw)) {
      const rootId = await resolveNamingSessionRootId(parentIdRaw, user.id);
      if (rootId !== null) {
        const sessionRows = await getNamingSessionResults(rootId, user.id);
        const rootRow = sessionRows.find((row) => row.id === rootId);
        if (rootRow) {
          const excludeHangul = new Set(
            sessionRows.flatMap((row) => (JSON.parse(row.result) as NameApiResult).candidates.map((c) => c.hangul))
          );
          const created = await createPreviewForInput(user.id, JSON.parse(rootRow.requestPayload) as NamingInputPayload, {
            excludeHangul,
            rootNamingResultId: rootId,
          });
          if (created.ok) redirect(`/naming?preview=${created.result.previewId}`);
        }
      }
      // 대상을 못 찾으면 조용히 폴백해 평범한 새 위저드처럼 동작한다.
    }

    // 결제 복귀·재시도 — 주문에 저장된 선택으로 복원한다.
    const orderIdRaw = Number(params.orderId);
    let previewIdFromOrder: number | null = null;
    if (Number.isInteger(orderIdRaw)) {
      const order = await getPaymentOrderById(orderIdRaw, user.id);
      if (order && order.productType === "naming") {
        let selection = null;
        try {
          selection = order.pendingPayload ? parseSelectionPayload(JSON.parse(order.pendingPayload)) : null;
        } catch {
          selection = null;
        }
        if (selection) {
          previewIdFromOrder = selection.previewId;
          initialSelection = selection.selectedHangul;
          restoredOrder = {
            id: order.id,
            status: order.status,
            candidateCount: order.candidateCount,
            autoSubmit: params.paymentReturn === "1",
          };
        }
      }
    }

    const previewIdRaw = previewIdFromOrder ?? Number(params.preview);
    if (Number.isInteger(previewIdRaw)) {
      const row = await getNamingPreview(previewIdRaw, user.id);
      if (row) initialPreview = await loadPreviewResult(row);
    }
    if (!initialPreview) {
      // 미리보기가 만료됐거나 남의 것이면 주문 복원도 의미가 없다.
      initialSelection = [];
      restoredOrder = null;
    } else {
      // 그 사이 다른 레포트로 이미 받은 이름은 선택에서 뺀다.
      const reported = new Set(initialPreview.reportedHangul);
      initialSelection = initialSelection.filter((h) => !reported.has(h));
    }
  }

  return (
    <NamingWizardClient
      // 같은 /naming 경로 안에서 쿼리만 바뀌는 이동(예: 결과 화면 → "추천 목록으로 돌아가기")은 App
      // Router가 클라이언트 컴포넌트 state를 유지한 채 prop만 바꾼다 — 복원 상태가 바뀌면 key로
      // 위저드를 새로 마운트해 초기값이 확실히 반영되게 한다.
      key={`${initialPreview?.previewId ?? "new"}-${restoredOrder?.id ?? ""}-${inProgressOrder?.orderId ?? ""}`}
      isLoggedIn={Boolean(user)}
      isAdmin={isAdminUser(user)}
      inProgressOrder={inProgressOrder}
      initialPreview={initialPreview}
      initialSelection={initialSelection}
      restoredOrder={restoredOrder}
    />
  );
}
