// 결제(페이앱, CLAUDE.md 0.4) — 체크아웃 세션 생성. 페이앱 서버를 직접 호출하지 않는다(payapp.ts
// 참고 — JS SDK 방식이라 프론트가 직접 결제창을 연다). 여기서는 로컬 payment_order(pending)만
// 만들고, 프론트가 lite.js로 결제창을 여는 데 필요한 clientConfig를 돌려준다.
//
// Phase 23(CLAUDE.md 0.8) — 프리미엄 작명은 "미리보기에서 고른 이름 수 × 이름당 정액"으로만
// 결제한다. payload = { previewId, selectedHangul }. 3/5/10 세트가(price_tier)와 "더 추천받기"
// 1,100원 정액은 /naming에서 더 이상 쓰지 않는다. 가족 조화 작명은 별도 라우트(family-checkout).

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createPaymentOrder, getActiveDiscountCodeByCode, markOrderStatus } from "@/lib/db-payment";
import type { CandidateCount } from "@/lib/naming/config";
import { computeDiscountedAmount, FREE_ORDER_PAY_TYPE, getAppBaseUrl } from "@/lib/payment/config";
import { getPaymentProvider } from "@/lib/payment/provider";
import { priceNamingSelection } from "@/app/api/name/_pipeline";

interface CheckoutRequestBody {
  /** 표시용으로 클라이언트가 함께 보내지만 신뢰하지 않는다 — 서버가 selectedHangul 개수로 다시 센다. */
  candidateCount?: number;
  /** { previewId, selectedHangul } — 서버가 미리보기 소유권·선택 유효성을 검증하고, 결제 복귀
   * (모바일 풀리다이렉트) 시 선택 화면 복원을 위해 payment_order.pending_payload로 저장한다. */
  payload?: unknown;
  /** 결제 모달에서 "적용"한 할인코드(2026.8.7). 서버가 다시 조회해 독립적으로 재계산한다. */
  discountCode?: string;
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: CheckoutRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  const priced = await priceNamingSelection(currentUser.id, body.payload);
  if (!priced.ok) {
    return NextResponse.json({ error: priced.error }, { status: priced.status });
  }
  const candidateCount = priced.selectedCount as CandidateCount;
  const price = priced.price;

  let amount = price;
  let discountSnapshot: { code: string; percent: number; originalAmount: number } | null = null;
  if (typeof body.discountCode === "string" && body.discountCode.trim() !== "") {
    const discount = await getActiveDiscountCodeByCode(body.discountCode);
    if (!discount) {
      return NextResponse.json({ error: "유효하지 않거나 만료된 할인코드입니다." }, { status: 400 });
    }
    amount = computeDiscountedAmount(price, discount.discountPercent);
    discountSnapshot = { code: discount.code, percent: discount.discountPercent, originalAmount: price };
  }

  // 검증을 통과한 선택만(클라이언트가 덧붙인 다른 필드 없이) 저장한다.
  const pendingPayload = JSON.stringify(priced.selection);
  const order = await createPaymentOrder(currentUser.id, candidateCount, amount, pendingPayload, discountSnapshot);

  // 100% 할인(0원) — 페이앱은 1,000원 미만 결제창을 열 수 없으므로 PG를 거치지 않고 서버가 곧바로
  // paid로 전이한다. 금액은 위에서 서버가 할인코드를 재조회해 계산한 값이라 클라이언트가 조작할 수
  // 없다. 이후 소비(claimPaymentOrder)·생성 실패 시 되돌리기 흐름은 일반 결제 주문과 동일하다.
  if (amount === 0) {
    await markOrderStatus(order.id, "paid", null, FREE_ORDER_PAY_TYPE);
    return NextResponse.json({ orderId: order.id, amount, free: true });
  }

  const baseUrl = getAppBaseUrl();
  const provider = getPaymentProvider();
  const checkout = provider.buildCheckoutSession({
    order,
    goodName: `유어네임 작명 레포트 ${candidateCount}개`,
    feedbackUrl: `${baseUrl}/api/payment/webhook`,
    returnUrl: `${baseUrl}/naming?paymentReturn=1&orderId=${order.id}`,
  });

  return NextResponse.json({ orderId: order.id, amount, checkout });
}
