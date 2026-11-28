// app/api/name 을 호출하는 클라이언트 전용 fetch 래퍼 + 화면에서 쓰는 타입 재수출.
// lib/naming/ 폴더 규칙(8.1)과 무관한 프론트엔드 전용 코드라 app/ 아래 별도로 둔다.

import type { Candidate, ElementDistribution, Gender, Manseryeok, Saju, Surname, YongsinResult } from "@/lib/naming/types";
import type { CandidateCount } from "@/lib/naming/config";
import type { NamingReport } from "@/lib/llm/explain";
import type { NamingSelectionPayload } from "./naming-selection";

export type { NamingSelectionPayload } from "./naming-selection";

/** 위저드가 입력받는 값 — 생년월일시·성씨·성별(CLAUDE.md 0.8). 미리보기 생성 요청에 쓰이고,
 * naming_preview.request_payload로 저장돼 레포트 단계의 사주 재계산 근거가 된다. */
export interface NamingInputPayload {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  isLunar: boolean;
  isLeapMonth?: boolean;
  surnameHangul: string;
  surnameHanja?: string;
  gender: Gender;
}

/** naming_result.request_payload로 저장되는 형태(마이페이지·관리자 화면이 생년월일시 표시에 읽는다).
 * Phase 23(0.8)부터는 입력값 + previewId/selectedHangul이 저장되고, 그 이전 결과에는
 * candidateCount/orderId/parentNamingResultId가 남아 있다(레거시 표시 호환용으로 선택 필드). */
export interface NameRequestPayload extends NamingInputPayload {
  candidateCount?: CandidateCount;
  orderId?: number;
  parentNamingResultId?: number;
  previewId?: number;
  selectedHangul?: string[];
}

/** /api/name 레포트 생성 요청(0.8) — 생년월일시는 보내지 않는다(서버가 미리보기 저장값으로 재계산). */
export interface NameReportRequest extends NamingSelectionPayload {
  /** 결제를 마친 payment_order.id. 관리자 무료 테스트(3개 이하)가 아니면 필수. */
  orderId?: number;
}

/** /api/name/preview 응답(0.8). */
export interface NamePreviewResult {
  previewId: number;
  yongsin: YongsinResult;
  surname: Surname;
  /** 지금까지 보여준 후보 전체(더보기마다 뒤에 이어붙음). 이름·한자·글자별 훈만 화면에 쓴다. */
  candidates: Candidate[];
  /** 이 미리보기에서 이미 레포트를 받은 이름 — 선택 화면에서 비활성화한다. */
  reportedHangul: string[];
  hasMore: boolean;
}

export interface NameApiResult {
  saju: Saju;
  elementDistribution: ElementDistribution;
  yongsin: YongsinResult;
  manseryeok: Manseryeok;
  surname: Surname;
  candidates: Candidate[];
  report: NamingReport | null;
  /** 레거시(Phase 23 이전) — 이 결과 생성 시점 기준 "같은 사주로 더 추천받기" 잔여 개수 스냅샷.
   * Phase 23 이후 결과에는 없고 대신 previewId가 있다. */
  moreAvailableCount?: number;
  /** Phase 23(0.8) — 이 레포트를 만든 미리보기 id. 결과 화면의 "추천 목록으로 돌아가기" CTA 대상. */
  previewId?: number;
  /** 이 결과가 저장된 naming_result.id. DB에 저장되는 JSON 자체에는 없다(저장 시점엔 자기 id를
   * 모르는 닭-달걀 문제) — /api/name 응답에는 저장 직후 채워 보내고, 마이페이지 상세 조회 시엔
   * 라우트 파라미터 id로 채운다. */
  namingResultId?: number | null;
  /** CLAUDE.md 0.6 — 같은 세션의 추가 라운드로 생성된 결과인지. true면 report에 summary·sajuStory가
   * 없다(LLM 비용 최소화). */
  isAdditionalRound?: boolean;
}

export interface NameApiError {
  error: string;
  options?: string[];
  code?: string;
}

export type NameApiOutcome<T = NameApiResult> =
  | { ok: true; data: T }
  | { ok: false; error: string; surnameOptions?: string[]; authRequired?: boolean; paymentRequired?: boolean };

async function postJson<T>(url: string, body: unknown): Promise<NameApiOutcome<T>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요." };
  }

  if (!response.ok) {
    let errBody: Partial<NameApiError> = {};
    try {
      errBody = await response.json();
    } catch {
      // 응답 본문이 JSON이 아닌 경우 기본 메시지로 대체.
    }
    return {
      ok: false,
      error: errBody.error ?? `요청이 실패했습니다. (${response.status})`,
      surnameOptions: errBody.options,
      // 로그인 베타 — 401 + AUTH_REQUIRED면 일반 에러 배너 대신 로그인 필요 모달로 수렴시킨다.
      authRequired: response.status === 401 && errBody.code === "AUTH_REQUIRED",
      // 결제(CLAUDE.md 0.4) — 402 + PAYMENT_REQUIRED면 일반 에러 배너 대신 결제 모달로 수렴시킨다.
      paymentRequired: response.status === 402 && errBody.code === "PAYMENT_REQUIRED",
    };
  }

  return { ok: true, data: (await response.json()) as T };
}

/** 선택한 이름으로 LLM 레포트를 생성한다(유료, 0.8). */
export function submitNaming(payload: NameReportRequest): Promise<NameApiOutcome<NameApiResult>> {
  return postJson<NameApiResult>("/api/name", payload);
}

/** 무료 미리보기 시작(20개, LLM 미호출). */
export function startNamePreview(payload: NamingInputPayload): Promise<NameApiOutcome<NamePreviewResult>> {
  return postJson<NamePreviewResult>("/api/name/preview", { payload });
}

/** 미리보기 이름 삭제(0.9) — "뜻이 이상해요"(meaning) / "마음에 안 들어요"(dislike). */
export function sendNameFeedback(
  previewId: number,
  hangul: string,
  reason: "meaning" | "dislike"
): Promise<NameApiOutcome<{ ok: true }>> {
  return postJson<{ ok: true }>("/api/name/preview/feedback", { previewId, hangul, reason });
}

/** 미리보기 더보기(이미 보여준·삭제한 이름 제외하고 다음 20의 배수까지 채움). */
export function loadMoreNamePreview(previewId: number): Promise<NameApiOutcome<NamePreviewResult>> {
  return postJson<NamePreviewResult>("/api/name/preview", { previewId });
}
