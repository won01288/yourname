// 결제(페이앱, CLAUDE.md 0.4) — 절대 URL 생성 등 provider 구현이 공통으로 쓰는 잡다한 설정.

import type { CandidateCount } from "../naming/config";

// 관리자 테스트 편의(CLAUDE.md 0.4/0.6) — app/api/name/route.ts는 정식 출시 전 임시로 관리자
// 전용으로 게이트돼 있다(5장 Phase 6~). 관리자가 이 개수(최소 티어)를 선택하면 결제 흐름을
// 반복하지 않고 결제 없이 바로 생성할 수 있게 한다 — 나머지 파이프라인(사주 계산 → 후보 생성
// → LLM 해설)을 빠르게 반복 검증하기 위함이다. 관리자 게이트가 풀리기 전(6장 미결정, "프리미엄
// 작명 공개 오픈 여부")까지만 안전하며, 게이트를 제거할 때 이 조건도 함께 재검토해야 한다.
// route.ts(서버, 실제 강제)와 InputForm.tsx(클라이언트, 결제 모달 스킵용 UX)가 값을 공유한다.
export const ADMIN_FREE_TIER_CANDIDATE_COUNT: CandidateCount = 3;

// 프리미엄 작명 "먼저 둘러보고, 고른 만큼 결제"(CLAUDE.md 0.8, Phase 23) — 미리보기에서 한 번에
// 레포트로 받을 수 있는 최대 이름 수, 그리고 관리자 무료 테스트 조건. 가족 조화 작명은 여전히
// 위 ADMIN_FREE_TIER_CANDIDATE_COUNT("정확히 3개")를 그대로 쓴다 — 이 함수는 /naming 전용이다.
export const NAMING_SELECTION_MAX = 10;

export function isAdminFreeNamingSelection(isAdmin: boolean, selectedCount: number): boolean {
  return isAdmin && selectedCount >= 1 && selectedCount <= ADMIN_FREE_TIER_CANDIDATE_COUNT;
}

// 선택 개수 × 이름당 정액(naming_unit_price). 체크아웃·할인코드 미리보기·결제 모달 표시가 모두
// 이 함수로 계산해 서로 어긋나지 않게 한다(실제 청구는 서버가 DB 단가로 다시 계산).
export function computeNamingPrice(selectedCount: number, unitPrice: number): number {
  return selectedCount * unitPrice;
}

// feedbackurl/returnurl은 페이앱이 우리 서버로 다시 호출/리다이렉트하는 절대경로라 반드시
// https://도메인 형태여야 한다. APP_BASE_URL을 명시적으로 준 경우 그걸 쓰고, 없으면 Vercel이
// 자동으로 채워주는 VERCEL_URL로 배포 도메인을 추정하며, 그마저 없으면(로컬 개발) localhost로
// 폴백한다 — 로컬에서는 페이앱이 실제로 도달할 수 없으니 ngrok 등 외부 접근 가능한 URL이
// 별도로 필요하다(README/CLAUDE.md에 안내).
export function getAppBaseUrl(): string {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

// 할인코드(2026.8.7) — 페이앱 최소 결제금액(1,000원, app/admin/pricing의 기존 가드와 동일 기준)
// 밑으로는 내려가지 않도록 클램프한다. 검증 API와 체크아웃 API가 정확히 같은 계산을 하도록
// 공용 함수로 뺐다 — 둘 중 하나만 고치면 표시 금액과 실제 청구 금액이 어긋나는 사고를 막는다.
// 단, 할인 후 금액이 0원(100% 할인)이면 0을 그대로 돌려준다 — 체크아웃 라우트가 이 경우 페이앱을
// 거치지 않고 주문을 바로 paid로 만든다(FREE_ORDER_PAY_TYPE). 1~999원 구간만 1,000원으로 올린다.
export function computeDiscountedAmount(originalAmount: number, discountPercent: number): number {
  const discounted = Math.round((originalAmount * (100 - discountPercent)) / 100);
  if (discounted <= 0) return 0;
  return Math.max(1000, discounted);
}

// 100% 할인으로 0원이 된 주문의 payment_order.pay_type 값(관리자 가시성 전용, 페이앱 코드 아님).
export const FREE_ORDER_PAY_TYPE = "free";

// "같은 사주로 더 추천받기"(CLAUDE.md 0.6, Phase 20 2026.8.7) 전용 가격 정책 — 최초 프리미엄 결제
// (price_tier, 3/5/10 세트 절대가)와 달리 이름 1개당 정액을 매기고 1~10개를 자유롭게 선택하게
// 한다. 세트 가격이 아니라 개당 가격인 이유는, 더 추천받기는 이미 한 번 받은 세트의 "나머지"를
// 채우는 소액 추가 결제라 3/5/10 같은 고정 세트보다 원하는 만큼만 사는 편이 자연스럽기 때문이다.
export const MORE_CANDIDATE_PRICE_PER_NAME = 1100;
export const MORE_CANDIDATE_COUNT_MIN = 1;
export const MORE_CANDIDATE_COUNT_MAX = 10;

export function computeMorePrice(candidateCount: number): number {
  return candidateCount * MORE_CANDIDATE_PRICE_PER_NAME;
}

// 가족 조화 작명의 "같은 사주로 더 추천받기"(Phase 22, 2026.8.17) 전용 정액 — 프리미엄 작명의
// 위 정책을 그대로 확장한다. 2,000원은 사용자가 직접 지정한 고정값(2026.8.17 가격 재조정) — 최초
// 결제 티어(아래 family_price_tier 시딩값)의 최저 개당가(10개 티어, 이름당 2,000원)와 맞췄다.
// 1~10개 자유 선택 범위는 최초 결제와 동일하게 MORE_CANDIDATE_COUNT_MIN/MAX를 그대로 공유한다.
export const FAMILY_MORE_CANDIDATE_PRICE_PER_NAME = 2000;

export function computeFamilyMorePrice(candidateCount: number): number {
  return candidateCount * FAMILY_MORE_CANDIDATE_PRICE_PER_NAME;
}
