// 할인코드(CLAUDE.md 0.4 연장, 2026.8.7) — 결제 모달에서 "적용" 버튼을 눌렀을 때 즉시 할인가를
// 미리 보여주기 위한 조회 전용 라우트. 여기서 반환하는 discountedAmount는 화면 표시용일 뿐이고,
// 실제 결제 금액은 app/api/payment/checkout/route.ts가 이 코드를 다시 조회해 독립적으로
// 재계산한다(클라이언트가 보낸 값을 신뢰하지 않는다).

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { resolveFamilySessionRootId, getFamilyPriceForCandidateCount } from "@/lib/db-family";
import { getActiveDiscountCodeByCode } from "@/lib/db-payment";
import { CANDIDATE_COUNT_OPTIONS, type CandidateCount } from "@/lib/naming/config";
import {
  computeDiscountedAmount,
  computeFamilyMorePrice,
  MORE_CANDIDATE_COUNT_MAX,
  MORE_CANDIDATE_COUNT_MIN,
} from "@/lib/payment/config";
import { priceNamingSelection } from "@/app/api/name/_pipeline";

interface ValidateRequestBody {
  code?: string;
  candidateCount?: number;
  /** 프리미엄 작명(CLAUDE.md 0.8, Phase 23) — { previewId, selectedHangul }. 있으면 체크아웃과
   * 똑같이 서버가 미리보기·선택을 검증하고 "선택 개수 × 이름당 정액"으로 원가를 계산한다. */
  namingSelection?: unknown;
  /** 가족 조화 작명의 "같은 사주로 더 추천받기"(Phase 22) 버전 — 이름당 정액
   * (FAMILY_MORE_CANDIDATE_PRICE_PER_NAME) 기준으로 계산한다. */
  parentFamilyNamingResultId?: number;
  /** 가족 조화 작명 최초 결제면 'family_naming'(family_price_tier 조회). 프리미엄 작명은 이제
   * namingSelection으로만 계산하므로 이 필드가 필요 없다. */
  productType?: "naming" | "family_naming";
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: ValidateRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  if (typeof body.code !== "string" || body.code.trim() === "") {
    return NextResponse.json({ error: "할인코드를 입력해 주세요." }, { status: 400 });
  }
  let originalAmount: number;

  if (body.namingSelection !== undefined) {
    // 프리미엄 작명(0.8) — 체크아웃과 같은 함수로 계산해 표시 금액과 실제 청구액이 어긋나지 않게 한다.
    const priced = await priceNamingSelection(currentUser.id, body.namingSelection);
    if (!priced.ok) {
      return NextResponse.json({ error: priced.error }, { status: priced.status });
    }
    originalAmount = priced.price;
  } else if (typeof body.parentFamilyNamingResultId === "number") {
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
    const sessionRootId = await resolveFamilySessionRootId(body.parentFamilyNamingResultId, currentUser.id);
    if (sessionRootId === null) {
      return NextResponse.json({ error: "더 추천받기 대상 결과를 찾을 수 없습니다." }, { status: 404 });
    }
    originalAmount = computeFamilyMorePrice(body.candidateCount as CandidateCount);
  } else if (body.productType === "family_naming") {
    if (
      typeof body.candidateCount !== "number" ||
      !(CANDIDATE_COUNT_OPTIONS as readonly number[]).includes(body.candidateCount)
    ) {
      return NextResponse.json(
        { error: `candidateCount는 ${CANDIDATE_COUNT_OPTIONS.join("/")} 중 하나여야 합니다.` },
        { status: 400 }
      );
    }
    const tierPrice = await getFamilyPriceForCandidateCount(body.candidateCount as CandidateCount);
    if (tierPrice === null) {
      return NextResponse.json({ error: "가격 정보를 찾을 수 없습니다." }, { status: 500 });
    }
    originalAmount = tierPrice;
  } else {
    return NextResponse.json({ error: "할인을 적용할 결제 정보가 없습니다." }, { status: 400 });
  }

  const discount = await getActiveDiscountCodeByCode(body.code);
  if (!discount) {
    return NextResponse.json({ valid: false, error: "유효하지 않거나 만료된 할인코드입니다." }, { status: 200 });
  }

  const discountedAmount = computeDiscountedAmount(originalAmount, discount.discountPercent);

  return NextResponse.json({
    valid: true,
    code: discount.code,
    discountPercent: discount.discountPercent,
    originalAmount,
    discountedAmount,
  });
}
