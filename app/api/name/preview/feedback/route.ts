// 프리미엄 작명 미리보기 "이름 삭제"(CLAUDE.md 0.9). 사용자가 타일의 삭제 버튼으로 이름을 지우며
// 사유("뜻이 이상해요"=meaning / "마음에 안 들어요"=dislike)를 고른다.
//   1) 저장된 미리보기(naming_preview.candidates)에서 그 이름을 뺀다 — 새로고침해도 다시 안 보이고,
//      더보기가 줄어든 개수만큼 더 채운다(loadMoreBatchSize).
//   2) name_feedback에 기록한다 — 사유와 무관하게 이 사용자의 이후 미리보기에서 제외되고,
//      meaning은 관리자 화면(/admin/name-feedback)에 모인다.
// 바디: { previewId: number, hangul: string, reason: "meaning" | "dislike" }

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getNamingPreview, updateNamingPreviewCandidates } from "@/lib/db-auth";
import { recordNameFeedback, type NameFeedbackReason } from "@/lib/db-name-feedback";
import type { Candidate } from "@/lib/naming/types";
import type { NamingInputPayload } from "@/app/lib/name-client";

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "로그인이 필요합니다.", code: "AUTH_REQUIRED" }, { status: 401 });
  }

  let body: { previewId?: unknown; hangul?: unknown; reason?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  const { previewId, hangul, reason } = body;
  if (typeof previewId !== "number" || !Number.isInteger(previewId) || typeof hangul !== "string" || !hangul) {
    return NextResponse.json({ error: "previewId와 hangul이 필요합니다." }, { status: 400 });
  }
  if (reason !== "meaning" && reason !== "dislike") {
    return NextResponse.json({ error: "삭제 사유가 올바르지 않습니다." }, { status: 400 });
  }

  const preview = await getNamingPreview(previewId, currentUser.id);
  if (!preview) {
    return NextResponse.json({ error: "추천 목록을 찾을 수 없습니다. 처음부터 다시 시도해 주세요." }, { status: 404 });
  }
  if (preview.reportedHangul.includes(hangul)) {
    return NextResponse.json({ error: "이미 레포트를 받은 이름은 삭제할 수 없습니다." }, { status: 400 });
  }

  const candidates = JSON.parse(preview.candidates) as Candidate[];
  const target = candidates.find((c) => c.hangul === hangul);
  if (!target) {
    // 이미 삭제됐거나(중복 클릭) 목록에 없는 이름 — 결과는 같으므로 성공으로 응답한다.
    return NextResponse.json({ ok: true });
  }

  const input = JSON.parse(preview.requestPayload) as NamingInputPayload;
  await recordNameFeedback({
    userId: currentUser.id,
    previewId,
    hangul,
    gender: input.gender,
    surnameHanja: input.surnameHanja ?? "",
    hanja: target.hanja.map((h, i) => ({ char: h.char, hun: h.hun ?? null, reading: hangul[i] ?? h.readings[0] ?? "" })),
    reason: reason as NameFeedbackReason,
  });
  await updateNamingPreviewCandidates(
    previewId,
    currentUser.id,
    candidates.filter((c) => c.hangul !== hangul),
    preview.hasMore
  );

  return NextResponse.json({ ok: true });
}
