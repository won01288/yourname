// 결제(CLAUDE.md 0.4) — 현재 가격을 공개 조회하는 전용 라우트. 로그인/결제 전 프론트가 가격을
// 미리 보여주는 데 쓴다. 가격 자체는 민감정보가 아니라 인증 게이트를 두지 않는다. 가격 변경은
// app/admin/pricing(관리자 Server Action)에서만 가능하다.
//
// Phase 23(CLAUDE.md 0.8) — 프리미엄 작명은 이름당 정액(namingUnitPrice)으로 결제한다. tiers
// (price_tier, 3/5/10 세트가)는 /naming에서 더 이상 쓰지 않지만 하위호환을 위해 함께 내려준다.

import { NextResponse } from "next/server";
import { getNamingUnitPrice, getPriceTiers } from "@/lib/db-payment";

export async function GET() {
  const [tiers, namingUnitPrice] = await Promise.all([getPriceTiers(), getNamingUnitPrice()]);
  return NextResponse.json({ tiers, namingUnitPrice });
}
