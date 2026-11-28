interface ComparisonRow {
  label: string;
  traditional: string;
  ours: string;
}

const ROWS: ComparisonRow[] = [
  {
    label: "소요 시간",
    traditional: "예약 후 1~2주 대기, 방문 상담",
    ours: "입력 즉시 이름 확인",
  },
  {
    label: "이용 가능 시간",
    traditional: "영업시간 내 방문·전화만",
    ours: "24시간 온라인",
  },
  {
    label: "근거 확인",
    traditional: "구두 설명 위주",
    ours: "계산 과정을 항목별로 공개",
  },
  {
    label: "다시 보기",
    traditional: "메모하지 않으면 다시 보기 어려움",
    ours: "마이페이지에서 30일간 다시 보기",
  },
  {
    label: "비용",
    traditional: "보통 수십만 원",
    ours: "추천은 무료, 고른 이름만 결제",
  },
];

// design.md 3장 카드 톤 재사용 — 새로운 표 스타일을 만들지 않고 기존 rounded-card/border 토큰으로
// 구성한다. 모바일에서는 항목별로 세로 스택, sm 이상에서만 3열 그리드로 정렬한다.
export default function ComparisonSection() {
  return (
    <section className="mx-auto mb-16 w-full max-w-3xl px-6">
      <h2 className="mb-1 text-center text-title font-bold text-text-primary">전통 작명원과 무엇이 다른가요</h2>
      <p className="mb-6 text-center text-body-sm leading-6 text-text-secondary">
        같은 정통 작명 이론, 다른 방식입니다.
      </p>

      <div className="overflow-hidden rounded-card border border-border bg-surface shadow-[var(--shadow-card)]">
        <div className="hidden grid-cols-[1.1fr_1fr_1fr] border-b border-border sm:grid">
          <div />
          <div className="border-l border-border px-4 py-4 text-center text-body-sm font-semibold text-text-secondary">
            전통 작명원
          </div>
          <div className="border-l border-border px-4 py-4 text-center text-body-sm font-semibold text-brand-600">
            유어네임 스마트 작명
          </div>
        </div>

        {ROWS.map((row) => (
          <div
            key={row.label}
            className="grid grid-cols-1 gap-2 border-b border-border px-4 py-4 last:border-b-0 sm:grid-cols-[1.1fr_1fr_1fr] sm:items-center sm:gap-0 sm:py-5"
          >
            <p className="text-body-sm font-semibold text-text-primary sm:px-1">{row.label}</p>
            <p className="flex items-start gap-1.5 text-body-sm leading-6 text-text-secondary sm:border-l sm:border-border sm:px-4">
              <span aria-hidden="true" className="mt-0.5 shrink-0 text-text-secondary">
                ✕
              </span>
              {row.traditional}
            </p>
            <p className="flex items-start gap-1.5 text-body-sm leading-6 text-text-primary sm:border-l sm:border-border sm:px-4">
              <span aria-hidden="true" className="mt-0.5 shrink-0 text-brand-600">
                ✓
              </span>
              {row.ours}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
