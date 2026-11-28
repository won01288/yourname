// 결제(페이앱, CLAUDE.md 0.7) — 가족 조화 작명 전용 체크아웃. app/api/payment/checkout/route.ts와
// 같은 패턴(로컬 payment_order(pending) 생성 → 프론트가 lite.js로 결제창을 직접 염)을 따른다.
// "같은 사주로 더 추천받기"(Phase 22, 2026.8.17)는 3/5/10 세트가(family_price_tier) 대신 이름당
// 정액(FAMILY_MORE_CANDIDATE_PRICE_PER_NAME)으로 분기한다 — checkout/route.ts와 동일한 구조.
// 할인코드 검증 로직은 상품 무관이라 그대로 재사용한다.

import { NextResponse } from "next/server";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";
import { getCurrentUser } from "@/lib/auth";
import { createPaymentOrder, getActiveDiscountCodeByCode, markOrderStatus } from "@/lib/db-payment";
import { getFamilyPriceForCandidateCount, resolveFamilySessionRootId } from "@/lib/db-family";
import { CANDIDATE_COUNT_OPTIONS, type CandidateCount } from "@/lib/naming/config";
import {
  computeDiscountedAmount,
  FREE_ORDER_PAY_TYPE,
  computeFamilyMorePrice,
  getAppBaseUrl,
  MORE_CANDIDATE_COUNT_MAX,
  MORE_CANDIDATE_COUNT_MIN,
} from "@/lib/payment/config";
import { getPaymentProvider } from "@/lib/payment/provider";

interface FamilyCheckoutRequestBody {
  candidateCount?: number;
  /** 결제 시작 시점의 위저드 입력값(FamilyNameRequestPayload) — checkout/route.ts와 동일한 이유로
   * 깊은 검증 없이 그대로 직렬화한다(최종 제출은 app/api/family-name/route.ts가 다시 검증). */
  payload?: unknown;
  discountCode?: string;
}

export async function POST(request: Request) {
  if (!FAMILY_NAMING_ENABLED) {
    return NextResponse.json({ error: "현재 제공하지 않는 서비스입니다.", code: "SERVICE_DISABLED" }, { status: 404 });
  }
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: FamilyCheckoutRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  // "같은 사주로 더 추천받기"(Phase 22) — payload에 parentFamilyNamingResultId가 있으면 이 체크아웃은
  // 3/5/10 세트가 아니라 1~10개 자유 선택 + 이름당 정액 요금이다. app/api/payment/checkout/route.ts와
  // 동일하게 클라이언트 주장을 그대로 믿지 않고 소유권·세션 루트를 서버가 다시 확인한다.
  const rawPayload = body.payload && typeof body.payload === "object" ? (body.payload as Record<string, unknown>) : null;
  const parentFamilyNamingResultId =
    rawPayload && typeof rawPayload.parentFamilyNamingResultId === "number"
      ? rawPayload.parentFamilyNamingResultId
      : undefined;

  let candidateCount: CandidateCount;
  let price: number;

  if (parentFamilyNamingResultId !== undefined) {
    if (
      typeof body.candidateCount !== "number" ||
      !Number.isInteger(body.candidateCount) ||
      body.candidateCount < MORE_CANDIDATE_COUNT_MIN ||
      body.candidateCount > MORE_CANDIDATE_COUNT_MAX
    ) {
      return NextResponse.json(
        { error: `candidateCount는 ${MORE_CANDIDATE_COUNT_MIN}~${MORE_CANDIDATE_COUNT_MAX} 사이의 정수여야 합니다.` },
        { status: 400 }
      );
    }
    candidateCount = body.candidateCount as CandidateCount;

    const sessionRootId = await resolveFamilySessionRootId(parentFamilyNamingResultId, currentUser.id);
    if (sessionRootId === null) {
      return NextResponse.json({ error: "더 추천받기 대상 결과를 찾을 수 없습니다." }, { status: 404 });
    }

    price = computeFamilyMorePrice(candidateCount);
  } else {
    if (
      typeof body.candidateCount !== "number" ||
      !(CANDIDATE_COUNT_OPTIONS as readonly number[]).includes(body.candidateCount)
    ) {
      return NextResponse.json(
        { error: `candidateCount는 ${CANDIDATE_COUNT_OPTIONS.join("/")} 중 하나여야 합니다.` },
        { status: 400 }
      );
    }
    candidateCount = body.candidateCount as CandidateCount;

    const tierPrice = await getFamilyPriceForCandidateCount(candidateCount);
    if (tierPrice === null) {
      return NextResponse.json({ error: "가격 정보를 찾을 수 없습니다." }, { status: 500 });
    }
    price = tierPrice;
  }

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

  const pendingPayload = body.payload && typeof body.payload === "object" ? JSON.stringify(body.payload) : null;
  const order = await createPaymentOrder(
    currentUser.id,
    candidateCount,
    amount,
    pendingPayload,
    discountSnapshot,
    "family_naming"
  );

  // 100% 할인(0원) — checkout/route.ts와 동일하게 페이앱을 거치지 않고 바로 paid로 전이한다.
  if (amount === 0) {
    await markOrderStatus(order.id, "paid", null, FREE_ORDER_PAY_TYPE);
    return NextResponse.json({ orderId: order.id, amount, free: true });
  }

  const baseUrl = getAppBaseUrl();
  const provider = getPaymentProvider();
  const checkout = provider.buildCheckoutSession({
    order,
    goodName:
      parentFamilyNamingResultId !== undefined
        ? `유어네임 가족 조화 작명 이름 더 추천받기 ${candidateCount}개`
        : `유어네임 가족 조화 작명 ${candidateCount}개`,
    feedbackUrl: `${baseUrl}/api/payment/webhook`,
    returnUrl: `${baseUrl}/family-naming?paymentReturn=1&orderId=${order.id}`,
  });

  return NextResponse.json({ orderId: order.id, amount, checkout });
}
