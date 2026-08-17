"use client";

import { useState } from "react";
import Link from "next/link";
import { formatShortDateTimeFromSql } from "@/app/lib/date-format";

export interface SavedFamilyNamingItem {
  id: number;
  createdAt: string;
  surnameLabel: string; // 예: "김(金)"
  candidateCount: number;
  candidateNames: string[];
  /** 자녀 생년월일시 짧은 표기. 예: "93.8.23 08:40" */
  childBirthLabel: string;
}

interface SavedFamilyNamingListProps {
  items: SavedFamilyNamingItem[];
}

// 마이페이지 — 저장된 "가족 조화 작명" 결과 목록. SavedNamingList.tsx(프리미엄 작명)와 달리
// v1은 "더 추천받기" 세션 개념이 없어 그룹핑 없는 단순 목록이다.
export default function SavedFamilyNamingList({ items: initialItems }: SavedFamilyNamingListProps) {
  const [items, setItems] = useState(initialItems);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleDelete(id: number) {
    setErrorMessage(null);
    setDeletingId(id);
    try {
      const response = await fetch(`/api/history/family-naming/${id}`, { method: "DELETE" });
      if (!response.ok) {
        setErrorMessage("삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch {
      setErrorMessage("서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setDeletingId(null);
    }
  }

  if (items.length === 0) {
    return (
      <p className="rounded-control border border-border bg-surface-muted p-4 text-[13px] text-text-secondary">
        저장된 가족 조화 프리미엄 작명 결과가 없습니다.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {errorMessage && (
        <p role="alert" className="text-[13px] text-[var(--status-alert)]">
          {errorMessage}
        </p>
      )}
      {items.map((item) => (
        <div
          key={item.id}
          className="flex items-center justify-between gap-3 rounded-control border border-border bg-surface-muted px-4 py-3"
        >
          <Link href={`/mypage/family-naming/${item.id}`} className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-medium text-text-primary">
              {item.surnameLabel}씨 · 후보 {item.candidateCount}개
            </p>
            <p className="truncate text-[12px] text-text-secondary">{item.candidateNames.join(" · ")}</p>
            <p className="text-[12px] text-text-secondary">자녀 생년월일시: {item.childBirthLabel}</p>
            <p className="text-[12px] text-text-secondary">검색일시: {formatShortDateTimeFromSql(item.createdAt)}</p>
          </Link>
          <button
            type="button"
            onClick={() => handleDelete(item.id)}
            disabled={deletingId === item.id}
            className="shrink-0 rounded-control px-2.5 py-2 text-[12px] font-medium text-[var(--status-alert)] transition-colors hover:bg-[color-mix(in_srgb,var(--status-alert)_12%,transparent)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-400)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface-muted)]"
          >
            {deletingId === item.id ? "삭제 중…" : "삭제"}
          </button>
        </div>
      ))}
    </div>
  );
}
