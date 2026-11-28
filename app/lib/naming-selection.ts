// 프리미엄 작명 미리보기 선택 검증(CLAUDE.md 0.8, Phase 23). 체크아웃(app/api/payment/checkout)·
// 할인코드 미리보기·레포트 생성(app/api/name)이 모두 이 함수 하나로 같은 기준을 적용한다 — 셋 중
// 하나만 느슨해지면 "결제는 됐는데 생성은 400" 같은 어긋남이 생기기 때문이다.
// 순수 함수(DB·Next 의존 없음)라 vitest로 직접 고정한다.

import { NAMING_SELECTION_MAX } from "../../lib/payment/config";

/** /naming 레포트 요청·결제 payload. 생년월일시는 클라이언트가 보내지 않는다 — 서버가
 * naming_preview.request_payload로 재계산한다. */
export interface NamingSelectionPayload {
  previewId: number;
  selectedHangul: string[];
}

export type SelectionValidation =
  | { ok: true; selected: string[] }
  | { ok: false; error: string };

export function parseSelectionPayload(raw: unknown): NamingSelectionPayload | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (typeof record.previewId !== "number" || !Number.isInteger(record.previewId)) return null;
  if (!Array.isArray(record.selectedHangul)) return null;
  if (!record.selectedHangul.every((v) => typeof v === "string")) return null;
  return { previewId: record.previewId, selectedHangul: record.selectedHangul as string[] };
}

/**
 * @param selected 사용자가 고른 이름(hangul)
 * @param availableHangul 이 미리보기에 저장된(=실제로 보여준) 후보 이름 전체
 * @param reportedHangul 이 미리보기에서 이미 레포트를 받은 이름
 */
export function validateSelection(
  selected: string[],
  availableHangul: Iterable<string>,
  reportedHangul: Iterable<string>
): SelectionValidation {
  if (selected.length === 0) {
    return { ok: false, error: "이름을 1개 이상 선택해 주세요." };
  }
  if (selected.length > NAMING_SELECTION_MAX) {
    return { ok: false, error: `한 번에 최대 ${NAMING_SELECTION_MAX}개까지 선택할 수 있습니다.` };
  }
  if (new Set(selected).size !== selected.length) {
    return { ok: false, error: "같은 이름을 중복으로 선택할 수 없습니다." };
  }
  const available = new Set(availableHangul);
  if (!selected.every((h) => available.has(h))) {
    return { ok: false, error: "추천 목록에 없는 이름이 포함되어 있습니다." };
  }
  const reported = new Set(reportedHangul);
  if (selected.some((h) => reported.has(h))) {
    return { ok: false, error: "이미 레포트를 받은 이름이 포함되어 있습니다." };
  }
  return { ok: true, selected };
}
