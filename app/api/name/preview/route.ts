// 프리미엄 작명 무료 미리보기(CLAUDE.md 0.8, Phase 23). 사주 → 용신 → 후보 생성까지만 하고
// LLM은 호출하지 않는다(비용 0). 보여준 후보는 naming_preview에 그대로 저장해, 레포트 단계
// (/api/name)가 재생성 없이 이 저장본에서 선택한 이름만 골라 쓰게 한다 — 후보 생성이 상위
// 비율 내 무작위 선택(3.6.5)이라 재생성하면 다른 이름·한자가 나올 수 있기 때문이다.
//
// 바디:
//   { payload: NamingInputPayload } → 새 미리보기 생성(20개)
//   { previewId: number }          → 더보기(이미 보여준 이름 전부 제외하고 20개 추가)

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getNamingPreview, updateNamingPreviewCandidates } from "@/lib/db-auth";
import { shuffleArray } from "@/app/lib/shuffle";
import type { Candidate } from "@/lib/naming/types";
import type { NamingInputPayload, NamePreviewResult } from "@/app/lib/name-client";
import {
  computeSajuContext,
  createPreviewForInput,
  generateCandidates,
  getUserExcludedHangul,
  loadMoreBatchSize,
  isValidNamingInput,
  resolveSurname,
} from "../_pipeline";

export async function POST(request: Request) {
  // 미리보기는 로그인 필수(0.8) — 결과를 계정에 저장해야 결제 복귀·새로고침에도 같은 목록을
  // 복원할 수 있고, 무료 이름 목록을 비로그인으로 대량 수집하는 것도 막는다.
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: { payload?: unknown; previewId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  // 더보기 -------------------------------------------------------------------
  if (body.previewId !== undefined) {
    if (typeof body.previewId !== "number" || !Number.isInteger(body.previewId)) {
      return NextResponse.json({ error: "previewId가 올바르지 않습니다." }, { status: 400 });
    }
    const preview = await getNamingPreview(body.previewId, currentUser.id);
    if (!preview) {
      return NextResponse.json({ error: "추천 목록을 찾을 수 없습니다. 처음부터 다시 시도해 주세요." }, { status: 404 });
    }
    const input = JSON.parse(preview.requestPayload) as NamingInputPayload;
    const existing = JSON.parse(preview.candidates) as Candidate[];

    const surnameResult = await resolveSurname(input.surnameHangul, input.surnameHanja);
    if (!surnameResult.ok) {
      return NextResponse.json({ error: surnameResult.error }, { status: 400 });
    }
    const [context, userExcluded] = await Promise.all([
      computeSajuContext(input),
      getUserExcludedHangul(currentUser.id),
    ]);
    // 이미 보여준 이름 + 이 세션에서 이미 레포트 받은 이름(과거 세션에서 이어진 미리보기라면
    // 그 세션의 이름은 생성 시점에 이미 제외돼 existing에 없다) + 사용자가 삭제한 이름(0.9,
    // existing에서는 이미 빠져 있음) 전부 제외한다.
    const excludeHangul = new Set([...existing.map((c) => c.hangul), ...preview.reportedHangul, ...userExcluded]);
    const { candidates: added, poolSize } = await generateCandidates({
      surname: surnameResult.surname,
      gender: input.gender,
      context,
      // 삭제로 줄어든 만큼까지 채워 다음 20의 배수가 되게 한다(18개 → 22개 추가 → 40개).
      candidateCount: loadMoreBatchSize(existing.length),
      excludeHangul,
    });

    const merged = [...existing, ...shuffleArray(added)];
    const hasMore = poolSize - added.length > 0;
    await updateNamingPreviewCandidates(preview.id, currentUser.id, merged, hasMore);

    const result: NamePreviewResult = {
      previewId: preview.id,
      yongsin: context.yongsin,
      surname: surnameResult.surname,
      candidates: merged,
      reportedHangul: preview.reportedHangul,
      hasMore,
    };
    return NextResponse.json(result);
  }

  // 새 미리보기 ----------------------------------------------------------------
  if (!isValidNamingInput(body.payload)) {
    return NextResponse.json(
      { error: "필수 필드가 누락되었습니다. year/month/day/hour/minute/isLunar/surnameHangul/gender(M 또는 F)를 확인하세요." },
      { status: 400 }
    );
  }
  const created = await createPreviewForInput(currentUser.id, body.payload);
  if (!created.ok) {
    return NextResponse.json({ error: created.error, options: created.options }, { status: 400 });
  }
  return NextResponse.json(created.result);
}
