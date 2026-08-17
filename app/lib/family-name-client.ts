// app/api/family-name 을 호출하는 클라이언트 전용 fetch 래퍼 + 화면에서 쓰는 타입 재수출.
// app/lib/name-client.ts와 병렬 구조 — lib/naming/ 폴더 규칙(8.1)과 무관한 프론트엔드 전용 코드다.

import type { BirthInput } from "@/lib/saju";
import type { Candidate, Gender, Manseryeok, Saju, Surname, YongsinResult, ElementDistribution } from "@/lib/naming/types";
import type { CandidateCount } from "@/lib/naming/config";
import type { FamilyYongsinResult } from "@/lib/naming/familyYongsin";
import type { FamilyNamingReport } from "@/lib/llm/explainFamily";

export interface FamilyNameRequestPayload {
  child: BirthInput;
  father: BirthInput;
  mother: BirthInput;
  surnameHangul: string;
  surnameHanja?: string;
  /** 자녀 성별 — given_name 후보 풀 선택에만 쓰인다. 부모 성별은 애초에 입력받지 않는다
   * (사주 계산에는 성별이 쓰이지 않는다는 기존 원칙과 동일, CLAUDE.md 3.7). */
  gender: Gender;
  /** 추천받을 이름 개수. 최초 결제면 3/5/10, "같은 사주로 더 추천받기"(Phase 22)면 1~10 자유 선택. */
  candidateCount: CandidateCount;
  /** 결제 — candidateCount만큼 생성할 권리를 산 payment_order.id(product_type='family_naming'). */
  orderId?: number;
  /** "같은 사주로 더 추천받기"(Phase 22). 이 결과가 속한 세션의 family_naming_result.id(루트든
   * 자식이든 무관 — 서버가 매번 세션 루트를 재계산한다). 최초 생성이면 없다. */
  parentFamilyNamingResultId?: number;
}

export interface FamilyMemberResult {
  saju: Saju;
  manseryeok: Manseryeok;
  elementDistribution: ElementDistribution;
  /** 이 사람 개인 용신(참고용) — 실제 후보 생성에는 familyYongsin이 쓰였다. */
  yongsin: YongsinResult;
}

export interface FamilyNameApiResult {
  child: FamilyMemberResult;
  father: FamilyMemberResult;
  mother: FamilyMemberResult;
  familyYongsin: FamilyYongsinResult;
  surname: Surname;
  candidates: Candidate[];
  report: FamilyNamingReport | null;
  /** 이 결과가 저장된 family_naming_result.id. 저장 시점엔 자기 id를 모르는 닭-달걀 문제 때문에
   * DB에 저장되는 JSON 자체에는 없다 — 응답에는 저장 직후 채워 보낸다. */
  familyNamingResultId?: number | null;
  /** Phase 22 — 이 결과 생성 시점 기준 "같은 사주로 더 추천받기" 잔여 개수 스냅샷. 레거시 데이터
   * (이 필드 신설 이전에 저장된 결과)는 undefined — 0으로 취급한다. */
  moreAvailableCount?: number;
  /** Phase 22 — "같은 사주로 더 추천받기" 추가 라운드로 생성된 결과인지. true면 report에
   * familySummary·familyStory·motherChildStory·fatherChildStory가 없다(LLM 비용 최소화를 위해
   * 생성 자체를 생략했다). */
  isAdditionalRound?: boolean;
}

export interface FamilyNameApiError {
  error: string;
  options?: string[];
  code?: string;
}

export type FamilyNameApiOutcome =
  | { ok: true; data: FamilyNameApiResult }
  | { ok: false; error: string; surnameOptions?: string[]; authRequired?: boolean; paymentRequired?: boolean };

export async function submitFamilyNaming(payload: FamilyNameRequestPayload): Promise<FamilyNameApiOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/family-name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    return { ok: false, error: "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요." };
  }

  if (!response.ok) {
    let body: Partial<FamilyNameApiError> = {};
    try {
      body = await response.json();
    } catch {
      // 응답 본문이 JSON이 아닌 경우 기본 메시지로 대체.
    }
    return {
      ok: false,
      error: body.error ?? `요청이 실패했습니다. (${response.status})`,
      surnameOptions: body.options,
      authRequired: response.status === 401 && body.code === "AUTH_REQUIRED",
      paymentRequired: response.status === 402 && body.code === "PAYMENT_REQUIRED",
    };
  }

  const data = (await response.json()) as FamilyNameApiResult;
  return { ok: true, data };
}
