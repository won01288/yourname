"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { NamingInputPayload } from "@/app/lib/name-client";
import type { Gender } from "@/lib/naming/types";
import type { CandidateCount } from "@/lib/naming/config";
import {
  ADMIN_FREE_TIER_CANDIDATE_COUNT,
  MORE_CANDIDATE_COUNT_MIN,
  MORE_CANDIDATE_PRICE_PER_NAME,
} from "@/lib/payment/config";
import { BirthDateFields, BirthTimeFields, daysInMonth, todayKst } from "./BirthDateTimeFields";

interface InputFormProps {
  /** Phase 23(CLAUDE.md 0.8) — 마지막 단계 버튼은 결제가 아니라 무료 미리보기 시작이다. */
  onSubmit: (payload: NamingInputPayload) => void;
  submitting: boolean;
  /** 성씨 한자가 여럿이라 API가 특정을 요구할 때 사용자가 채워준다. */
  surnameOptions: string[] | null;
  errorMessage: string | null;
  /** 성씨 한자 재선택·로그인 후 재개 등으로 폼이 재마운트될 때 이전에 입력했던 값을 복원한다. */
  initialValues?: NamingInputPayload | null;
  /** 로그인 베타 — 미리보기도 로그인이 필요하다(0.8). 서버(app/api/name/preview)의 401이 실제
   * 보안 경계이고, 이 prop은 UX 목적(제출 자체를 막고 안내)일 뿐이다. */
  isLoggedIn: boolean;
  /** isLoggedIn이 false일 때 최종 제출 대신 호출된다. 지금까지 입력한 값을 그대로 넘겨,
   * 로그인 후 이어서 제출할 수 있게 한다(부모가 sessionStorage에 보관). */
  onLoginRequired: (payload: NamingInputPayload) => void;
  /** 로그인 후 이어서 제출하는 흐름(resume)에서만 마지막 단계로 바로 이동시키기 위해 쓴다.
   * 생략하면 항상 0단계(기본 정보)부터 시작한다(2026.7.30). */
  initialStep?: number;
}

const STEP_LABELS = ["기본 정보", "생년월일", "태어난 시각", "입력 확인"];
export const NAMING_WIZARD_LAST_STEP = STEP_LABELS.length - 1;

export default function InputForm({
  onSubmit,
  submitting,
  surnameOptions,
  errorMessage,
  initialValues,
  isLoggedIn,
  onLoginRequired,
  initialStep,
}: InputFormProps) {
  const [step, setStep] = useState(initialStep ?? 0);

  const [gender, setGender] = useState<Gender | null>(initialValues?.gender ?? null);
  const [surnameHangul, setSurnameHangul] = useState(initialValues?.surnameHangul ?? "");
  const [surnameHanja, setSurnameHanja] = useState("");
  // 등록된 성씨(4.4, 현재 100개/102행)인지 입력 즉시(디바운스) 확인한다 — 이게 없으면 등록 안 된
  // 성씨로 4단계 위저드를 끝까지 채우고 로그인·결제까지 거친 뒤에야 마지막 제출에서 실패를 알게 된다.
  // "확인 중" 상태는 별도 state로 두지 않고, 마지막으로 확인 완료된 값(surnameCheckResult)과
  // 현재 입력값을 렌더 시점에 비교해 파생한다 — effect 본문에서 setState를 동기 호출하면
  // cascading render를 유발한다는 린트 규칙(react-hooks/set-state-in-effect)을 피하기 위함이다.
  const [surnameCheckResult, setSurnameCheckResult] = useState<{
    hangul: string;
    status: "valid" | "invalid" | "error";
    hanjaOptions: string[];
  } | null>(null);
  // 응답이 도착했을 때 이미 더 최신 입력에 대한 요청이 진행 중이면(빠르게 이어 타이핑) 그 응답을
  // 버리기 위한 순번 가드.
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

  const [isLunar, setIsLunar] = useState(initialValues?.isLunar ?? false);
  const [isLeapMonth, setIsLeapMonth] = useState(initialValues?.isLeapMonth ?? false);
  const [year, setYear] = useState(() => initialValues?.year ?? todayKst().year);
  const [month, setMonth] = useState(() => initialValues?.month ?? todayKst().month);
  const [day, setDay] = useState(() => initialValues?.day ?? todayKst().day);

  const [timeUnknown, setTimeUnknown] = useState(false);
  const [hour, setHour] = useState(initialValues?.hour ?? 12);
  const [minute, setMinute] = useState(initialValues?.minute ?? 0);

  const dayOptions = useMemo(() => Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1), [year, month]);
  // 월/년이 바뀌어 그 달의 일수가 줄어들면(예: 31일 선택 후 2월로 변경) day를 그대로 두지 않고
  // 매 렌더마다 유효 범위로 클램프한다 — effect로 별도 setState하지 않고 읽는 시점에만 보정한다.
  const effectiveDay = Math.min(day, dayOptions.length);

  const trimmedSurnameHangul = surnameHangul.trim();
  const surnameCheckMatchesInput = surnameCheckResult?.hangul === trimmedSurnameHangul;
  const surnameCheckStatus: "idle" | "checking" | "valid" | "invalid" | "error" = !trimmedSurnameHangul
    ? "idle"
    : surnameCheckMatchesInput
      ? surnameCheckResult.status
      : "checking";
  // 성씨 한자 선택지 — 서버가 실제 제출 시 돌려준 값(surnameOptions prop, 드문 폴백)이 있으면
  // 그걸 우선하고, 없으면 위 사전 확인(surnameCheckResult)이 찾은 값을 쓴다.
  const hanjaOptions =
    surnameOptions ?? (surnameCheckStatus === "valid" && surnameCheckMatchesInput ? surnameCheckResult.hanjaOptions : null);
  const step1Valid =
    gender !== null &&
    trimmedSurnameHangul.length > 0 &&
    surnameCheckStatus === "valid" &&
    (!hanjaOptions || hanjaOptions.length <= 1 || surnameHanja.length > 0);
  const step2Valid = year > 0 && month >= 1 && month <= 12;
  const step3Valid = true;

  function goNext() {
    setStep((s) => Math.min(s + 1, STEP_LABELS.length - 1));
  }

  function goBack() {
    setStep((s) => Math.max(s - 1, 0));
  }

  function buildPayload(): NamingInputPayload | null {
    if (!gender) return null; // step1Valid가 이전 단계에서 이미 강제하므로 도달하지 않는다.
    return {
      gender,
      surnameHangul: surnameHangul.trim(),
      surnameHanja: surnameHanja || undefined,
      isLunar,
      isLeapMonth: isLunar ? isLeapMonth : undefined,
      year,
      month,
      day: effectiveDay,
      hour: timeUnknown ? 12 : hour,
      minute: timeUnknown ? 0 : minute,
    };
  }

  function handleSubmit() {
    const payload = buildPayload();
    if (!payload) return;
    // 로그인 베타 — 비로그인 상태면 API를 호출하지 않고 로그인 안내로 대신한다. 서버도
    // 독립적으로 401을 강제하므로 이 체크는 UX용 사전 차단일 뿐이다.
    if (!isLoggedIn) {
      onLoginRequired(payload);
      return;
    }
    onSubmit(payload);
  }

  const summaryPayload = step === STEP_LABELS.length - 1 ? buildPayload() : null;

  return (
    <section className="mx-auto w-full max-w-md px-6 pb-28">
      <div className="relative rounded-card border border-border bg-surface p-6 shadow-[var(--shadow-elevated)] sm:p-8">
        {/* design.md 4장 — 핵심 카드 상단 액센트 바 */}
        <div className="-mx-6 -mt-6 mb-7 h-[3px] rounded-t-card bg-gradient-to-r from-brand-400 to-brand-600 sm:-mx-8 sm:-mt-8" />

        {/* 진행 표시 — 번호형 단계 인디케이터 */}
        <div className="mb-5 flex items-center gap-1.5">
          {STEP_LABELS.map((label, i) => (
            <Fragment key={label}>
              <div
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-pill text-[11px] font-bold transition-colors ${
                  i <= step ? "bg-brand-600 text-white" : "bg-surface-muted text-text-secondary"
                }`}
              >
                {i < step ? "✓" : i + 1}
              </div>
              {i < STEP_LABELS.length - 1 && (
                <div
                  className={`h-[2px] flex-1 rounded-pill transition-colors ${
                    i < step ? "bg-brand-400" : "bg-border"
                  }`}
                />
              )}
            </Fragment>
          ))}
        </div>
        <p className="mb-6 text-[13px] font-medium text-text-secondary">{STEP_LABELS[step]}</p>

        {step === 0 && (
          <div className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-text-primary">성별</label>
              <div className="flex gap-2">
                {(["F", "M"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-control border px-3.5 py-3 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
                      gender === g
                        ? "border-brand-600 bg-brand-50 text-brand-800"
                        : "border-border bg-surface text-text-secondary hover:bg-surface-muted"
                    }`}
                  >
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
                      {g === "F" ? (
                        <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                      ) : (
                        <rect x="1.5" y="1.5" width="9" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                      )}
                    </svg>
                    {g === "F" ? "여자" : "남자"}
                    {gender === g && <span aria-hidden="true">✓</span>}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="surname" className="mb-1.5 block text-[13px] font-medium text-text-primary">
                한글 성씨
              </label>
              <input
                id="surname"
                type="text"
                value={surnameHangul}
                onChange={(e) => {
                  setSurnameHangul(e.target.value);
                  setSurnameHanja("");
                }}
                placeholder="예: 김"
                maxLength={2}
                className="w-full rounded-control border border-border bg-surface px-3.5 py-2.5 text-[15px] text-text-primary outline-none transition-colors focus:border-brand-400"
              />
              {surnameCheckStatus === "checking" && (
                <p className="mt-1.5 text-[12px] text-text-secondary">확인 중…</p>
              )}
              {surnameCheckStatus === "invalid" && (
                <p role="alert" className="mt-1.5 text-[12px] text-[var(--status-alert)]">
                  등록되지 않은 성씨입니다. 다른 성씨를 입력해 주세요.
                </p>
              )}
              {surnameCheckStatus === "error" && (
                <p role="alert" className="mt-1.5 text-[12px] text-[var(--status-alert)]">
                  성씨 확인에 실패했습니다. 잠시 후 다시 시도해 주세요.
                </p>
              )}
              {surnameCheckStatus === "valid" && hanjaOptions && hanjaOptions.length <= 1 && (
                <p className="mt-1.5 text-[12px] text-brand-600">사용 가능한 성씨입니다.</p>
              )}
            </div>

            {hanjaOptions && hanjaOptions.length > 1 && (
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-text-primary">
                  성씨 한자를 선택해 주세요
                </label>
                <div className="flex flex-wrap gap-2">
                  {hanjaOptions.map((hanja) => (
                    <button
                      key={hanja}
                      type="button"
                      onClick={() => setSurnameHanja(hanja)}
                      className={`rounded-control border px-3.5 py-3 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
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
        )}

        {step === 1 && (
          <BirthDateFields
            isLunar={isLunar}
            onIsLunarChange={setIsLunar}
            isLeapMonth={isLeapMonth}
            onIsLeapMonthChange={setIsLeapMonth}
            year={year}
            onYearChange={setYear}
            month={month}
            onMonthChange={setMonth}
            day={effectiveDay}
            onDayChange={setDay}
            dayOptions={dayOptions}
          />
        )}

        {step === 2 && (
          <BirthTimeFields
            timeUnknown={timeUnknown}
            onTimeUnknownChange={setTimeUnknown}
            hour={hour}
            onHourChange={setHour}
            minute={minute}
            onMinuteChange={setMinute}
          />
        )}

        {step === 3 && summaryPayload && (
          <div className="flex flex-col gap-4">
            <dl className="flex flex-col gap-2 rounded-control border border-border bg-surface-muted px-4 py-3.5 text-[14px]">
              <div className="flex justify-between gap-3">
                <dt className="text-text-secondary">성씨 · 성별</dt>
                <dd className="font-medium text-text-primary">
                  {summaryPayload.surnameHangul}
                  {summaryPayload.surnameHanja ? `(${summaryPayload.surnameHanja})` : ""} ·{" "}
                  {summaryPayload.gender === "F" ? "여자" : "남자"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-secondary">생년월일</dt>
                <dd className="font-medium text-text-primary">
                  {summaryPayload.isLunar ? "음력 " : "양력 "}
                  {summaryPayload.year}.{summaryPayload.month}.{summaryPayload.day}
                  {summaryPayload.isLeapMonth ? " (윤달)" : ""}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-text-secondary">태어난 시각</dt>
                <dd className="font-medium text-text-primary">
                  {timeUnknown
                    ? "모름"
                    : `${String(summaryPayload.hour).padStart(2, "0")}:${String(summaryPayload.minute).padStart(2, "0")}`}
                </dd>
              </div>
            </dl>
            <p className="text-[13px] leading-6 text-text-secondary">
              사주에 맞는 이름 20개를 먼저 무료로 보여드려요. 마음에 드는 이름만 골라 작명 레포트를 받을 수
              있고, 레포트는 고른 이름 수만큼만 결제됩니다.
            </p>
          </div>
        )}

        {errorMessage && (
          <div className="mt-4 flex flex-col gap-2 rounded-control bg-[color-mix(in_srgb,var(--status-alert)_12%,transparent)] px-3.5 py-2.5">
            <p role="alert" className="text-[13px] leading-5 text-[var(--status-alert)]">
              {errorMessage}
            </p>
            {/* 해설 생성(LLM) 호출은 Anthropic 서버 쪽 순간적 오류로도 실패할 수 있음이 확인돼(2026.7.30),
                입력을 처음부터 다시 채우지 않고 같은 값으로 바로 재요청할 수 있게 한다. */}
            <button
              type="button"
              onClick={handleSubmit}
              className="self-start rounded-control border border-[var(--status-alert)] px-3 py-1.5 text-[12px] font-medium text-[var(--status-alert)] transition-colors hover:bg-[color-mix(in_srgb,var(--status-alert)_18%,transparent)]"
            >
              다시 시도
            </button>
          </div>
        )}

        {/* 모바일 하단 고정 CTA — 위저드의 유일한 진행 수단이라 스크롤 위치와 무관하게 항상
            엄지 닿는 위치에 둔다. sm 이상에서는 기존처럼 카드 안 정적 위치로 되돌아간다. */}
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-md gap-2 border-t border-border bg-[var(--bg-surface)]/95 px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md sm:static sm:z-auto sm:mt-7 sm:w-auto sm:max-w-none sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0 sm:pb-0 sm:backdrop-blur-none">
          {step > 0 && (
            <button
              type="button"
              onClick={goBack}
              className="rounded-control border border-border bg-surface px-4 py-3 text-[14px] font-medium text-text-primary transition-colors hover:bg-surface-muted active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              이전
            </button>
          )}
          {step < STEP_LABELS.length - 1 ? (
            <button
              type="button"
              disabled={step === 0 ? !step1Valid : step === 1 ? !step2Valid : !step3Valid}
              onClick={goNext}
              className="flex-1 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-4 py-3 text-[14px] font-medium text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              다음
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="flex-1 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-4 py-3 text-[14px] font-medium text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              {submitting ? "이름 찾는 중…" : "이름 추천 미리보기"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// "같은 사주로 더 추천받기"(CLAUDE.md 0.6, Phase 20 2026.8.7) 전용 개수 선택기 — 최초 결제(3/5/10
// 고정 세트)와 달리 이름 1개당 정액이라 1~10개 중 원하는 만큼만 스테퍼로 고른다. maxSelectable은
// 호출부가 MORE_CANDIDATE_COUNT_MAX와 이번 세션의 실제 잔여 개수(moreAvailableCount) 중 작은
// 값으로 이미 계산해 넘겨준다. pricePerName은 서비스별 정액(프리미엄 작명 1,100원, 가족 조화
// 작명 1,900원 — 3인분 계산이 들어가는 원가 구조 반영)이 달라 호출부가 넘긴다(Phase 22,
// FamilyInputForm.tsx가 이 컴포넌트를 그대로 재사용한다).
// Phase 23(0.8) 이후 프리미엄 작명(/naming)은 미리보기 선택 방식으로 바뀌어 이 컴포넌트를 쓰지
// 않는다 — 현재 호출부는 가족 조화 작명(FamilyInputForm.tsx)뿐이다.
export function MoreCandidateCountPicker({
  candidateCount,
  onChange,
  maxSelectable,
  isAdmin,
  pricePerName = MORE_CANDIDATE_PRICE_PER_NAME,
}: {
  candidateCount: CandidateCount;
  onChange: (count: CandidateCount) => void;
  maxSelectable: number;
  isAdmin: boolean;
  pricePerName?: number;
}) {
  const price = candidateCount * pricePerName;
  const isFreeAdminTier = isAdmin && candidateCount === ADMIN_FREE_TIER_CANDIDATE_COUNT;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] leading-6 text-text-secondary">
        이미 추천된 이름은 제외하고, 이름 1개당 {pricePerName.toLocaleString("ko-KR")}원으로 최대{" "}
        {maxSelectable}개까지 더 받을 수 있어요.
      </p>

      <div className="flex items-center justify-center gap-4 rounded-control border border-border bg-surface px-4 py-4">
        <button
          type="button"
          onClick={() => onChange(Math.max(MORE_CANDIDATE_COUNT_MIN, candidateCount - 1) as CandidateCount)}
          disabled={candidateCount <= MORE_CANDIDATE_COUNT_MIN}
          aria-label="개수 줄이기"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-border text-[18px] font-semibold text-text-primary transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
        >
          −
        </button>
        <span className="min-w-16 text-center text-[24px] font-semibold text-text-primary">{candidateCount}개</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(maxSelectable, candidateCount + 1) as CandidateCount)}
          disabled={candidateCount >= maxSelectable}
          aria-label="개수 늘리기"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-border text-[18px] font-semibold text-text-primary transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
        >
          +
        </button>
      </div>

      {isFreeAdminTier ? (
        <p className="text-center text-[14px] font-semibold text-brand-600">무료(관리자 테스트)</p>
      ) : (
        <p className="text-center text-[16px] font-semibold text-text-primary">
          {price.toLocaleString("ko-KR")}원
          <span className="ml-1.5 text-[12px] font-normal text-text-secondary">
            (이름당 {pricePerName.toLocaleString("ko-KR")}원)
          </span>
        </p>
      )}
    </div>
  );
}
