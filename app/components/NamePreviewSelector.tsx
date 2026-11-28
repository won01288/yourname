"use client";

import { useState } from "react";
import type { NamePreviewResult } from "@/app/lib/name-client";
import { computeNamingPrice, isAdminFreeNamingSelection, NAMING_SELECTION_MAX } from "@/lib/payment/config";
import ElementBadge from "./ElementBadge";

interface NamePreviewSelectorProps {
  preview: NamePreviewResult;
  /** 이름당 정액(/api/payment/price-tiers). 조회 전/실패면 null — 합계 표시만 생략한다. */
  unitPrice: number | null;
  isAdmin: boolean;
  /** 선택한 이름(hangul). 부모(NamingWizardClient)가 들고 있어 결제 모달·결제 복귀 후에도 유지된다. */
  selected: string[];
  onToggle: (hangul: string) => void;
  onLoadMore: () => void;
  /** 이름 삭제(0.9). 성공하면 true — 실패 시 부모가 errorMessage로 안내한다. */
  onRemove: (hangul: string, reason: "meaning" | "dislike") => Promise<boolean>;
  loadingMore: boolean;
  onSubmit: () => void;
  submitting: boolean;
  errorMessage: string | null;
  onRestart: () => void;
}

// 프리미엄 작명 무료 미리보기 선택 화면(CLAUDE.md 0.8, Phase 23). 이름·한자·글자별 "훈 음"만 보여주고
// (LLM 미호출), 사용자가 고른 이름만 유료 레포트로 넘긴다. 순위를 매기지 않으므로(3.6.1) 모든
// 타일을 같은 크기로 두고, 서버가 섞어 보낸 순서를 그대로 쓴다.
export default function NamePreviewSelector({
  preview,
  unitPrice,
  isAdmin,
  selected,
  onToggle,
  onLoadMore,
  onRemove,
  loadingMore,
  onSubmit,
  submitting,
  errorMessage,
  onRestart,
}: NamePreviewSelectorProps) {
  // 삭제 사유를 고르는 중인 이름. null이면 다이얼로그 닫힘.
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  async function handleRemove(reason: "meaning" | "dislike") {
    if (!removeTarget || removing) return;
    setRemoving(true);
    await onRemove(removeTarget, reason);
    setRemoving(false);
    setRemoveTarget(null);
  }

  const reported = new Set(preview.reportedHangul);
  const selectedSet = new Set(selected);
  const atMax = selected.length >= NAMING_SELECTION_MAX;
  const isFree = isAdminFreeNamingSelection(isAdmin, selected.length);
  const total = unitPrice !== null ? computeNamingPrice(selected.length, unitPrice) : null;

  return (
    <section className="mx-auto w-full max-w-3xl px-6 pb-40 pt-10">
      <header className="mb-6">
        <p className="text-[13px] font-medium text-brand-600">무료 이름 추천</p>
        <h1 className="mt-1 text-[24px] font-semibold leading-tight text-text-primary">
          {preview.surname.hangul}({preview.surname.hanja})씨에게 어울리는 이름
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-text-secondary">
          <span>
            사주 판정: <span className="font-medium text-text-primary">{preview.yongsin.strength}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>용신</span>
          {preview.yongsin.yongsin.map((el) => (
            <ElementBadge key={el} element={el} compact />
          ))}
        </div>
        <p className="mt-3 text-[13px] leading-6 text-text-secondary">
          모두 발음오행·수리·자원오행 기준을 통과한 이름입니다. 마음에 드는 이름을 최대 {NAMING_SELECTION_MAX}개까지
          골라 작명 레포트를 받아보세요
          {unitPrice !== null ? ` (이름당 ${unitPrice.toLocaleString("ko-KR")}원)` : ""}.
        </p>
      </header>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {preview.candidates.map((candidate) => {
          const isReported = reported.has(candidate.hangul);
          const isSelected = selectedSet.has(candidate.hangul);
          const disabled = isReported || (!isSelected && atMax);
          // "훈 음" — 훈은 DB hanja.hun(미리보기 풀은 hun IS NOT NULL로 걸러져 항상 있음), 음은 그 음절 자체.
          const glossLine = candidate.hanja
            .map((h, i) => (h.hun ? `${h.hun} ${candidate.hangul[i] ?? h.readings[0]}` : null))
            .filter((line): line is string => line !== null)
            .join(" · ");

          // 삭제 버튼 — 레포트 받은 이름·선택된 이름에는 두지 않는다(선택 해제 후 삭제). 마우스가
          // 있는 기기에서는 타일에 올렸을 때만 보이고, 터치 기기(hover 없음)에서는 항상 보인다.
          const canRemove = !isReported && !isSelected;

          return (
            <li key={candidate.hangul} className="group relative">
              {canRemove && (
                <button
                  type="button"
                  onClick={() => setRemoveTarget(candidate.hangul)}
                  aria-label={`${candidate.hangul} 삭제`}
                  title="이 이름 삭제"
                  className="absolute right-2 top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--status-alert)] text-white shadow-[var(--shadow-card)] transition-opacity hover:brightness-110 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--status-alert)] focus-visible:ring-offset-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    <path d="M2 2 L8 8 M8 2 L2 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggle(candidate.hangul)}
                disabled={disabled}
                aria-pressed={isSelected}
                className={`relative flex h-full w-full flex-col rounded-card border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-page)] ${
                  isSelected
                    ? "border-brand-600 bg-gradient-to-br from-brand-50 to-surface shadow-[var(--shadow-brand-glow)]"
                    : isReported
                      ? "cursor-not-allowed border-border bg-surface-muted opacity-60"
                      : disabled
                        ? "cursor-not-allowed border-border bg-surface opacity-50"
                        : "border-border bg-surface shadow-[var(--shadow-card)] hover:-translate-y-0.5 hover:shadow-[var(--shadow-elevated)]"
                }`}
              >
                {isSelected && (
                  <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white shadow-[var(--shadow-card)]">
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path
                        d="M1.5 5 L4 7.5 L8.5 2"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                )}
                <span className="text-[19px] font-semibold text-text-primary">{candidate.hangul}</span>
                <span className="mt-0.5 text-[15px] text-text-primary">
                  {preview.surname.hanja}
                  {candidate.hanja.map((h) => h.char).join("")}
                </span>
                {glossLine && <span className="mt-1 text-[11px] leading-4 text-text-secondary">{glossLine}</span>}
                {isReported && <span className="mt-2 text-[11px] font-medium text-brand-600">레포트 받음</span>}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 flex flex-col items-center gap-2">
        {preview.hasMore ? (
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="rounded-control border border-border bg-surface px-5 py-2.5 text-[14px] font-medium text-text-primary transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)]"
          >
            {loadingMore ? "불러오는 중…" : "이름 더보기"}
          </button>
        ) : (
          <p className="text-[13px] text-text-secondary">이 사주로 추천할 수 있는 이름을 모두 보여드렸어요.</p>
        )}
        <button
          type="button"
          onClick={onRestart}
          className="text-[12px] text-text-secondary underline-offset-2 hover:underline"
        >
          정보 다시 입력하기
        </button>
      </div>

      {/* 이름 삭제 사유 선택(0.9) */}
      {removeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-name-title"
          onClick={() => !removing && setRemoveTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-card border border-border bg-[var(--glass-bg)] p-6 shadow-[var(--shadow-elevated)] backdrop-blur-[var(--glass-blur)] sm:p-8"
          >
            <h2 id="remove-name-title" className="mb-2 text-[16px] font-semibold text-text-primary">
              &lsquo;{removeTarget}&rsquo; 이름을 삭제할까요?
            </h2>
            <p className="mb-5 text-[13px] leading-6 text-text-secondary">
              삭제한 이름은 앞으로 다시 추천되지 않아요. 이유를 알려주시면 추천 품질을 개선하는 데 참고할게요.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={removing}
                onClick={() => handleRemove("meaning")}
                className="w-full rounded-control border border-border bg-surface px-4 py-3 text-left text-[14px] font-medium text-text-primary transition-colors hover:border-[var(--status-alert)] hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                뜻이 이상해요
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={() => handleRemove("dislike")}
                className="w-full rounded-control border border-border bg-surface px-4 py-3 text-left text-[14px] font-medium text-text-primary transition-colors hover:border-[var(--status-alert)] hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                마음에 안 들어요
              </button>
              <button
                type="button"
                disabled={removing}
                onClick={() => setRemoveTarget(null)}
                className="mt-1 text-[13px] text-text-secondary underline-offset-2 hover:underline disabled:opacity-50"
              >
                {removing ? "삭제하는 중…" : "취소"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 하단 고정 바 — 선택 개수·합계·레포트 생성 버튼 */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {errorMessage && (
            <p role="alert" className="text-[12px] leading-5 text-[var(--status-alert)]">
              {errorMessage}
            </p>
          )}
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1 text-[13px] leading-5">
              <p className="font-medium text-text-primary">
                {selected.length}개 선택
                <span className="font-normal text-text-secondary"> / 최대 {NAMING_SELECTION_MAX}개</span>
              </p>
              <p className="text-text-secondary">
                {selected.length === 0
                  ? "이름을 눌러 선택하세요"
                  : isFree
                    ? "무료(관리자 테스트)"
                    : total !== null
                      ? `총 ${total.toLocaleString("ko-KR")}원`
                      : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onSubmit}
              disabled={selected.length === 0 || submitting}
              className="shrink-0 rounded-control bg-gradient-to-r from-brand-400 to-brand-600 px-4 py-3 text-[14px] font-medium text-white shadow-[var(--shadow-brand-glow)] transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]"
            >
              선택한 이름 작명 레포트 생성
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
