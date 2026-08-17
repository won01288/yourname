// 결제(페이앱, CLAUDE.md 0.7) — 가족 조화 작명 전용 체크아웃. app/api/payment/checkout/route.ts와
// 같은 패턴(로컬 payment_order(pending) 생성 → 프론트가 lite.js로 결제창을 직접 염)을 따르되,
// v1은 "더 추천받기" 정액제 분기가 없어 3/5/10 세트가(family_price_tier)만 다룬다. 할인코드 검증
// 로직은 상품 무관이라 그대로 재사용한다.

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createPaymentOrder, getActiveDiscountCodeByCode } from "@/lib/db-payment";
import { getFamilyPriceForCandidateCount } from "@/lib/db-family";
import { CANDIDATE_COUNT_OPTIONS, type CandidateCount } from "@/lib/naming/config";
import { computeDiscountedAmount, getAppBaseUrl } from "@/lib/payment/config";
import { getPaymentProvider } from "@/lib/payment/provider";

interface FamilyCheckoutRequestBody {
  candidateCount?: number;
  /** 결제 시작 시점의 위저드 입력값(FamilyNameRequestPayload) — checkout/route.ts와 동일한 이유로
   * 깊은 검증 없이 그대로 직렬화한다(최종 제출은 app/api/family-name/route.ts가 다시 검증). */
  payload?: unknown;
  discountCode?: string;
}

export async function POST(request: Request) {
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

  if (typeof body.candidateCount !== "number" || !(CANDIDATE_COUNT_OPTIONS as readonly number[]).includes(body.candidateCount)) {
    return NextResponse.json(
      { error: `candidateCount는 ${CANDIDATE_COUNT_OPTIONS.join("/")} 중 하나여야 합니다.` },
      { status: 400 }
    );
  }
  const candidateCount = body.candidateCount as CandidateCount;

  const tierPrice = await getFamilyPriceForCandidateCount(candidateCount);
  if (tierPrice === null) {
    return NextResponse.json({ error: "가격 정보를 찾을 수 없습니다." }, { status: 500 });
  }

  let amount = tierPrice;
  let discountSnapshot: { code: string; percent: number; originalAmount: number } | null = null;
  if (typeof body.discountCode === "string" && body.discountCode.trim() !== "") {
    const discount = await getActiveDiscountCodeByCode(body.discountCode);
    if (!discount) {
      return NextResponse.json({ error: "유효하지 않거나 만료된 할인코드입니다." }, { status: 400 });
    }
    amount = computeDiscountedAmount(tierPrice, discount.discountPercent);
    discountSnapshot = { code: discount.code, percent: discount.discountPercent, originalAmount: tierPrice };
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

  const baseUrl = getAppBaseUrl();
  const provider = getPaymentProvider();
  const checkout = provider.buildCheckoutSession({
    order,
    goodName: `유어네임 가족 조화 작명 ${candidateCount}개`,
    feedbackUrl: `${baseUrl}/api/payment/webhook`,
    returnUrl: `${baseUrl}/family-naming?paymentReturn=1&orderId=${order.id}`,
  });

  return NextResponse.json({ orderId: order.id, amount, checkout });
}
