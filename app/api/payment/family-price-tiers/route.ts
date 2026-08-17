// 결제(CLAUDE.md 0.7) — 가족 조화 작명 가격을 공개 조회하는 전용 라우트. price-tiers/route.ts와
// 동일한 패턴(인증 게이트 없음, 가격 변경은 관리자 Server Action에서만).

import { NextResponse } from "next/server";
import { getFamilyPriceTiers } from "@/lib/db-family";

export async function GET() {
  const tiers = await getFamilyPriceTiers();
  return NextResponse.json({ tiers });
}
