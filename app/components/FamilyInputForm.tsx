"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import type { FamilyNameRequestPayload } from "@/app/lib/family-name-client";
import type { Gender } from "@/lib/naming/types";
import { CANDIDATE_COUNT_OPTIONS, DEFAULT_CANDIDATE_COUNT, type CandidateCount } from "@/lib/naming/config";
import {
  ADMIN_FREE_TIER_CANDIDATE_COUNT,
  FAMILY_MORE_CANDIDATE_PRICE_PER_NAME,
  MORE_CANDIDATE_COUNT_MAX,
} from "@/lib/payment/config";
import { formatBirthLine, formatGenderLabel } from "@/app/lib/search-summary";
import { BirthDateFields, BirthTimeFields, useBirthInputState } from "./BirthDateTimeFields";
import { MoreCandidateCountPicker } from "./InputForm";

// CLAUDE.md 0.7 — InputForm.tsx(프리미엄 작명)와 같은 위저드 골격(번호형 단계 인디케이터, 모바일
// 하단 고정 CTA, 성씨 사전 확인)을 따르되, 4단계로 구성한다: ① 자녀 정보(성별·성씨·생년월일시)
// ② 아빠 생년월일시 ③ 엄마 생년월일시 ④ 확인+추천 개수. "같은 사주로 더 추천받기"(Phase 22)는
// InputForm.tsx가 export하는 MoreCandidateCountPicker를 그대로 재사용한다.
//
// 2026.8.17 — ②·③ 단계(아빠/엄마 생년월일시)가 입력 필드 구성이 완전히 동일해(둘 다 BirthDateFields+
// BirthTimeFields뿐) 화면만 보면 지금 누구를 입력하는 중인지 헷갈린다는 피드백이 있었다. 기존
// "단계 이름 한 줄"(STEP_LABELS)만으로는 구분 신호가 너무 약해서, (1) 사람마다 다른 아이콘(자녀=사람
// 실루엣, 아빠=사각형, 엄마=원 — 자녀 성별 선택 버튼이 이미 쓰는 사각형=남자/원=여자 모티프를 그대로
// 재사용해 새 시각 언어를 만들지 않았다)과 설명 한 줄을 곁들인 큰 헤더로 키우고, (2) 아빠·엄마·확인
// 단계에는 그 앞서 입력한 사람들의 정보를 요약해 보여주는 RecapStrip을 추가해, 화면 자체가 서로
// 다르게 보이도록 했다(새 색상을 도입하지 않고 기존 브랜드 팔레트·아이콘 모티프만 재조합).
const STEP_DESCRIPTIONS = [
  "이름을 지어줄 자녀의 성별·성씨·생년월일시를 입력해 주세요.",
  "가족 공통 용신 계산에 반영할 아빠의 생년월일시를 입력해 주세요.",
  "가족 공통 용신 계산에 반영할 엄마의 생년월일시를 입력해 주세요.",
  "입력하신 세 분의 정보를 확인하고, 추천받을 이름 개수를 선택해 주세요.",
];

function StepIcon({ step }: { step: number }) {
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-50 text-brand-600">
      <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        {step === 0 && (
          <>
            <circle cx="8" cy="5.3" r="2.6" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M2.7 14c0-3.2 2.4-5.3 5.3-5.3s5.3 2.1 5.3 5.3"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </>
        )}
        {/* 아빠 — 자녀 성별 선택의 "남자" 버튼과 같은 사각형 모티프. */}
        {step === 1 && <rect x="2" y="2" width="12" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.6" />}
        {/* 엄마 — 자녀 성별 선택의 "여자" 버튼과 같은 원 모티프. */}
        {step === 2 && <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.6" />}
        {step === 3 && (
          <>
            <rect x="3" y="1.5" width="10" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M5.8 6.2h4.4M5.8 8.7h4.4M5.8 11.2h2.7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </>
        )}
      </svg>
    </span>
  );
}

interface RecapItem {
  label: string;
  detail: string;
}

// 지금 입력 중인 사람이 아니라 "앞서 입력을 마친 사람"을 요약해 보여줘, 지금 화면이 처음 보는
// 화면이 아니라 이미 진행 중인 가족 위저드의 다음 단계라는 걸 분명히 한다.
function RecapStrip({ items }: { items: RecapItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mb-5 flex flex-col gap-1.5 rounded-control border border-border bg-surface-muted px-3.5 py-3">
      <p className="text-micro font-medium text-text-secondary">앞서 입력한 정보</p>
      {items.map((item) => (
        <div key={item.label} className="flex items-start gap-2 text-caption text-text-secondary">
          <span className="mt-0.5 shrink-0 rounded-pill bg-brand-50 px-2 py-0.5 text-micro font-semibold text-brand-800">
            {item.label}
          </span>
          <span className="pt-0.5 leading-4">{item.detail}</span>
        </div>
      ))}
    </div>
  );
}

interface FamilyInputFormProps {
  onSubmit: (payload: FamilyNameRequestPayload) => void;
  submitting: boolean;
  surnameOptions: string[] | null;
  errorMessage: string | null;
  initialValues?: FamilyNameRequestPayload | null;
  isLoggedIn: boolean;
  isAdmin: boolean;
  onLoginRequired: (payload: FamilyNameRequestPayload) => void;
  onPaymentRequired: (payload: FamilyNameRequestPayload) => void;
  paidOrder: { id: number; candidateCount: CandidateCount } | null;
  initialStep?: number;
  priceByCount?: Partial<Record<CandidateCount, number>>;
  /** "같은 사주로 더 추천받기"(Phase 22) — 더 추천받기 모드일 때만 값이 있다. 이 개수를 넘는
   * 티어는 결제해도 그만큼 못 받으므로 선택지에서 비활성화한다(InputForm.tsx와 동일한 원칙). */
  moreAvailableCount?: number;
}

const STEP_LABELS = ["자녀 정보", "아빠 생년월일시", "엄마 생년월일시", "확인 및 추천 개수"];
export const FAMILY_WIZARD_LAST_STEP = STEP_LABELS.length - 1;

const CANDIDATE_COUNT_DESCRIPTIONS: Record<(typeof CANDIDATE_COUNT_OPTIONS)[number], string> = {
  3: "가장 빠르게 핵심만 훑어보고 싶다면",
  5: "균형 잡힌 개수로 비교하고 싶다면",
  10: "폭넓게 비교하며 직접 고르고 싶다면",
};

export default function FamilyInputForm({
  onSubmit,
  submitting,
  surnameOptions,
  errorMessage,
  initialValues,
  isLoggedIn,
  isAdmin,
  onLoginRequired,
  onPaymentRequired,
  paidOrder,
  initialStep,
  priceByCount,
  moreAvailableCount,
}: FamilyInputFormProps) {
  const [step, setStep] = useState(initialStep ?? 0);

  const [gender, setGender] = useState<Gender | null>(initialValues?.gender ?? null);
  const [surnameHangul, setSurnameHangul] = useState(initialValues?.surnameHangul ?? "");
  const [surnameHanja, setSurnameHanja] = useState("");
  // 성씨 사전 확인 — InputForm.tsx와 동일한 디바운스 패턴(4단계 끝까지 채운 뒤에야 등록 안 된
  // 성씨임을 알게 되는 것을 방지).
  const [surnameCheckResult, setSurnameCheckResult] = useState<{
    hangul: string;
    status: "valid" | "invalid" | "error";
    hanjaOptions: string[];
  } | null>(null);
  const surnameCheckRequestId = useRef(0);

  useEffect(() => {
    const trimmed = surnameHangul.trim();
    if (!trimmed) return;
    const requestId = ++surnameCheckRequestId.current;
    const timer = setTimeout(() => {
      fetch(`/api/surname-check?hangul=${encodeURIComponent(trimmed)}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("check failed"))))
        .then((data: { hanjaOptions?: string[] }) => {
          if (surnameCheckRequestId.current !== requestId) return;
          const options = data.hanjaOptions ?? [];
          setSurnameCheckResult({ hangul: trimmed, status: options.length > 0 ? "valid" : "invalid", hanjaOptions: options });
        })
        .catch(() => {
          if (surnameCheckRequestId.current !== requestId) return;
          setSurnameCheckResult({ hangul: trimmed, status: "error", hanjaOptions: [] });
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [surnameHangul]);

  // "같은 사주로 더 추천받기"(Phase 22) — InputForm.tsx와 동일한 클램프 원칙: 더 추천받기 모드는
  // 1~10개 자유 선택이라 initialValues(원본 세션의 candidateCount, 3/5/10 중 하나)가 이번에 남은
  // 개수보다 크면 남은 개수 이하로 클램프한다.
  const [candidateCount, setCandidateCount] = useState<CandidateCount>(() => {
    const preferred = initialValues?.candidateCount ?? DEFAULT_CANDIDATE_COUNT;
    if (moreAvailableCount === undefined) return preferred;
    const maxSelectable = Math.min(MORE_CANDIDATE_COUNT_MAX, moreAvailableCount);
    return Math.min(preferred, maxSelectable) as CandidateCount;
  });

  const child = useBirthInputState(initialValues?.child);
  const father = useBirthInputState(initialValues?.father);
  const mother = useBirthInputState(initialValues?.mother);

  const trimmedSurnameHangul = surnameHangul.trim();
  const surnameCheckMatchesInput = surnameCheckResult?.hangul === trimmedSurnameHangul;
  const surnameCheckStatus: "idle" | "checking" | "valid" | "invalid" | "error" = !trimmedSurnameHangul
    ? "idle"
    : surnameCheckMatchesInput
      ? surnameCheckResult.status
      : "checking";
  const hanjaOptions =
    surnameOptions ?? (surnameCheckStatus === "valid" && surnameCheckMatchesInput ? surnameCheckResult.hanjaOptions : null);
  const step1Valid =
    gender !== null &&
    trimmedSurnameHangul.length > 0 &&
    surnameCheckStatus === "valid" &&
    (!hanjaOptions || hanjaOptions.length <= 1 || surnameHanja.length > 0) &&
    child.year > 0 &&
    child.month >= 1 &&
    child.month <= 12;
  const step2Valid = father.year > 0 && father.month >= 1 && father.month <= 12;
  const step3Valid = mother.year > 0 && mother.month >= 1 && mother.month <= 12;
  const step4Valid = candidateCount !== null;

  // 2026.8.17 — 아빠·엄마·확인 단계에서 지금까지 입력한 가족 정보를 요약해 보여준다(RecapStrip).
  const childDetail = [
    gender ? formatGenderLabel(gender) : null,
    trimmedSurnameHangul ? `${trimmedSurnameHangul}씨` : null,
    formatBirthLine(child.toBirthInput()),
  ]
    .filter(Boolean)
    .join(" · ");
  const fatherDetail = formatBirthLine(father.toBirthInput());
  const motherDetail = formatBirthLine(mother.toBirthInput());
  const recapItems: RecapItem[] =
    step === 1
      ? [{ label: "자녀", detail: childDetail }]
      : step === 2
        ? [
            { label: "자녀", detail: childDetail },
            { label: "아빠", detail: fatherDetail },
          ]
        : step === 3
          ? [
              { label: "자녀", detail: childDetail },
              { label: "아빠", detail: fatherDetail },
              { label: "엄마", detail: motherDetail },
            ]
          : [];

  function goNext() {
    setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }

  function goBack() {
    setStep((s) => Math.max(s - 1, 0));
  }

  function handleSubmit() {
    if (!gender) return; // step1Valid가 이전 단계에서 이미 강제하므로 도달하지 않는다.
    const payload: FamilyNameRequestPayload = {
      gender,
      surnameHangul: surnameHangul.trim(),
      surnameHanja: surnameHanja || undefined,
      candidateCount,
      child: child.toBirthInput(),
      father: father.toBirthInput(),
      mother: mother.toBirthInput(),
      // "같은 사주로 더 추천받기"(Phase 22) — initialValues를 통해 그대로 흘러가는 제어 값이라
      // 별도 로컬 state 없이 여기서 직접 읽는다(InputForm.tsx와 동일한 패턴).
      ...(initialValues?.parentFamilyNamingResultId
        ? { parentFamilyNamingResultId: initialValues.parentFamilyNamingResultId }
        : {}),
    };
    if (!isLoggedIn) {
      onLoginRequired(payload);
      return;
    }
    if (isAdmin && candidateCount === ADMIN_FREE_TIER_CANDIDATE_COUNT) {
      onSubmit(payload);
      return;
    }
    if (!paidOrder || paidOrder.candidateCount !== candidateCount) {
      onPaymentRequired(payload);
      return;
    }
    onSubmit({ ...payload, orderId: paidOrder.id });
  }

  return (
    <section className="mx-auto w-full max-w-md px-6 pb-28">
      <div className="relative rounded-card border border-border bg-surface p-6 shadow-[var(--shadow-elevated)] sm:p-8">
        {/* design.md 4장 — 핵심 카드 상단 액센트 바 */}
        <div className="-mx-6 -mt-6 mb-7 h-[3px] rounded-t-card bg-gradient-to-r from-brand-400 to-brand-600 sm:-mx-8 sm:-mt-8" />

        <div className="mb-5 flex items-center gap-1.5">
          {STEP_LABELS.map((label, i) => (
            <Fragment key={label}>
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-micro font-bold transition-colors ${
                  i <= step ? "bg-brand-600 text-white" : "bg-surface-muted text-text-secondary"
                }`}
              >
                {i < step ? "✓" : i + 1}
              </div>
              {i < STEP_LABELS.length - 1 && (
                <div className={`h-[2px] flex-1 rounded-pill transition-colors ${i < step ? "bg-brand-400" : "bg-border"}`} />
              )}
            </Fragment>
          ))}
        </div>
        <div className="mb-5 flex items-start gap-3">
          <StepIcon step={step} />
          <div>
            <p className="text-title-sm font-bold text-text-primary">{STEP_LABELS[step]}</p>
            <p className="mt-0.5 text-caption leading-5 text-text-secondary">{STEP_DESCRIPTIONS[step]}</p>
          </div>
        </div>

        <RecapStrip items={recapItems} />

        {step === 0 && (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-4">
              <div>
                <label className="mb-1.5 block text-body-sm font-medium text-text-primary">자녀 성별</label>
                <div className="flex gap-2">
                  {(["F", "M"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-control border px-3.5 py-3 text-body font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
                        gender === g
                          ? "border-brand-600 bg-brand-50 text-brand-800"
                          : "border-border bg-surface text-text-secondary hover:bg-surface-muted"
                      }`}
                    >
                      {g === "F" ? "여자" : "남자"}
                      {gender === g && <span aria-hidden="true">✓</span>}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="family-surname" className="mb-1.5 block text-body-sm font-medium text-text-primary">
                  자녀 한글 성씨
                </label>
                <input
                  id="family-surname"
                  type="text"
                  value={surnameHangul}
                  onChange={(e) => {
                    setSurnameHangul(e.target.value);
                    setSurnameHanja("");
                  }}
                  placeholder="예: 김"
                  maxLength={2}
                  className="w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-body-lg text-text-primary outline-none transition-colors focus:border-brand-400"
                />
                {surnameCheckStatus === "checking" && <p className="mt-1.5 text-caption text-text-secondary">확인 중…</p>}
                {surnameCheckStatus === "invalid" && (
                  <p role="alert" className="mt-1.5 text-caption text-[var(--status-alert)]">
                    등록되지 않은 성씨입니다. 다른 성씨를 입력해 주세요.
                  </p>
                )}
                {surnameCheckStatus === "error" && (
                  <p role="alert" className="mt-1.5 text-caption text-[var(--status-alert)]">
                    성씨 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.
                  </p>
                )}
                {surnameCheckStatus === "valid" && hanjaOptions && hanjaOptions.length <= 1 && (
                  <p className="mt-1.5 text-caption text-brand-600">사용 가능한 성씨입니다.</p>
                )}
              </div>

              {hanjaOptions && hanjaOptions.length > 1 && (
                <div>
                  <label className="mb-1.5 block text-body-sm font-medium text-text-primary">성씨 한자를 선택해 주세요</label>
                  <div className="flex flex-wrap gap-2">
                    {hanjaOptions.map((hanja) => (
                      <button
                        key={hanja}
                        type="button"
                        onClick={() => setSurnameHanja(hanja)}
                        className={`rounded-control border px-3.5 py-3 text-body-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
                          surnameHanja === hanja
                            ? "border-brand-600 bg-brand-50 text-brand-800"
                            : "border-border bg-surface text-text-primary hover:bg-surface-muted"
                        }`}
                      >
                        {hanja}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-4 border-t border-border pt-5">
              <p className="text-body-sm font-medium text-text-primary">자녀 생년월일시</p>
              <BirthDateFields
                isLunar={child.isLunar}
                onIsLunarChange={child.setIsLunar}
                isLeapMonth={child.isLeapMonth}
                onIsLeapMonthChange={child.setIsLeapMonth}
                year={child.year}
                onYearChange={child.setYear}
                month={child.month}
                onMonthChange={child.setMonth}
                day={child.day}
                onDayChange={child.setDay}
                dayOptions={child.dayOptions}
              />
              <BirthTimeFields
                timeUnknown={child.timeUnknown}
                onTimeUnknownChange={child.setTimeUnknown}
                hour={child.hour}
                onHourChange={child.setHour}
                minute={child.minute}
                onMinuteChange={child.setMinute}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-4">
            <BirthDateFields
              isLunar={father.isLunar}
              onIsLunarChange={father.setIsLunar}
              isLeapMonth={father.isLeapMonth}
              onIsLeapMonthChange={father.setIsLeapMonth}
              year={father.year}
              onYearChange={father.setYear}
              month={father.month}
              onMonthChange={father.setMonth}
              day={father.day}
              onDayChange={father.setDay}
              dayOptions={father.dayOptions}
            />
            <BirthTimeFields
              timeUnknown={father.timeUnknown}
              onTimeUnknownChange={father.setTimeUnknown}
              hour={father.hour}
              onHourChange={father.setHour}
              minute={father.minute}
              onMinuteChange={father.setMinute}
            />
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4">
            <BirthDateFields
              isLunar={mother.isLunar}
              onIsLunarChange={mother.setIsLunar}
              isLeapMonth={mother.isLeapMonth}
              onIsLeapMonthChange={mother.setIsLeapMonth}
              year={mother.year}
              onYearChange={mother.setYear}
              month={mother.month}
              onMonthChange={mother.setMonth}
              day={mother.day}
              onDayChange={mother.setDay}
              dayOptions={mother.dayOptions}
            />
            <BirthTimeFields
              timeUnknown={mother.timeUnknown}
              onTimeUnknownChange={mother.setTimeUnknown}
              hour={mother.hour}
              onHourChange={mother.setHour}
              minute={mother.minute}
              onMinuteChange={mother.setMinute}
            />
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-2">
            {moreAvailableCount !== undefined ? (
              <MoreCandidateCountPicker
                candidateCount={candidateCount}
                onChange={setCandidateCount}
                maxSelectable={Math.min(MORE_CANDIDATE_COUNT_MAX, moreAvailableCount)}
                isAdmin={isAdmin}
                pricePerName={FAMILY_MORE_CANDIDATE_PRICE_PER_NAME}
              />
            ) : (
              <>
            <p className="mb-1 text-body-sm leading-6 text-text-secondary">
              순위 없이 모든 후보를 각자의 강점과 함께 보여드립니다. 원하는 개수를 선택해 주세요.
            </p>
            {CANDIDATE_COUNT_OPTIONS.map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setCandidateCount(count)}
                className={`flex items-center justify-between rounded-control border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
                  candidateCount === count ? "border-brand-600 bg-brand-50" : "border-border bg-surface hover:bg-surface-muted"
                }`}
              >
                <span>
                  <span className="flex items-baseline gap-2">
                    <span
                      className={`block text-title-sm font-semibold ${
                        candidateCount === count ? "text-brand-800" : "text-text-primary"
                      }`}
                    >
                      {count}개 추천받기
                    </span>
                    {isAdmin && count === ADMIN_FREE_TIER_CANDIDATE_COUNT ? (
                      <span className="text-body-sm font-medium text-brand-600">무료(관리자 테스트)</span>
                    ) : (
                      priceByCount?.[count] !== undefined && (
                        <span className="text-body-sm font-medium text-text-secondary">
                          {priceByCount[count]!.toLocaleString("ko-KR")}원
                        </span>
                      )
                    )}
                  </span>
                  <span className="mt-0.5 block text-caption text-text-secondary">{CANDIDATE_COUNT_DESCRIPTIONS[count]}</span>
                </span>
                {candidateCount === count && (
                  <span aria-hidden="true" className="text-brand-600">
                    ✓
                  </span>
                )}
              </button>
            ))}
              </>
            )}
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 flex flex-col gap-2 rounded-control bg-[color-mix(in_srgb,var(--status-alert)_12%,transparent)] px-3.5 py-2.5">
            <p role="alert" className="text-body-sm leading-5 text-[var(--status-alert)]">
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={handleSubmit}
              className="self-start rounded-control border border-[var(--status-alert)] px-3 py-1.5 text-caption font-medium text-[var(--status-alert)] transition-colors hover:bg-[color-mix(in_srgb,var(--status-alert)_18%,transparent)]"
            >
              다시 시도
            </button>
          </div>
        )}

        {/* 모바일 하단 고정 CTA — InputForm.tsx와 동일한 패턴(design.md 3.7). */}
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-md gap-2 border-t border-border bg-[var(--bg-surface)]/95 px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:z-auto sm:mt-7 sm:w-auto sm:max-w-none sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:pb-0 sm:backdrop-blur-none">
          {step > 0 && (
            <button
              type="button"
              onClick={goBack}
              className="rounded-control border border-border bg-surface px-4 py-3 text-body font-medium text-text-primary transition-colors hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              이전
            </button>
          )}
          {step < STEP_LABELS.length - 1 ? (
            <button
              type="button"
              disabled={step === 0 ? !step1Valid : step === 1 ? !step2Valid : !step3Valid}
              onClick={goNext}
              className="flex-1 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-4 py-3 text-body font-medium text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              다음
            </button>
          ) : (
            <button
              type="button"
              disabled={!step4Valid || submitting}
              onClick={handleSubmit}
              className="flex-1 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-4 py-3 text-body font-medium text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              {submitting ? "분석 중…" : "가족 조화 프리미엄 작명 시작"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
