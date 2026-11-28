import { NAMING_SELECTION_MAX, computeNamingPrice } from "@/lib/payment/config";

interface NamingPricingSectionProps {
  /** naming_unit_price(관리자 /admin/pricing에서 수정) — 페이지가 매 요청 getNamingUnitPrice()로 조회해
   * 넘긴다. 조회 실패(null)면 금액 대신 "-"를 보여준다. 가격을 하드코딩하지 않는다. */
  unitPrice: number | null;
}

// 스마트 작명(/naming) 가격 안내 — CLAUDE.md 0.8 "먼저 둘러보고, 고른 만큼 결제". 예전 3/5/10 세트가
// (PricingSection, 가족 조화 작명이 계속 사용)와 달리 미리보기는 무료이고, 레포트를 받을 이름 수 ×
// 이름당 정액만 결제한다. 예시 금액은 computeNamingPrice(체크아웃과 같은 함수)로 계산한다.
const EXAMPLE_COUNTS = [1, 3, 5, NAMING_SELECTION_MAX];

export default function NamingPricingSection({ unitPrice }: NamingPricingSectionProps) {
  const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-14">
      <div className="text-center">
        <h2 className="text-title font-bold text-text-primary">가격 안내</h2>
        <p className="mt-2 text-body-sm leading-6 text-text-secondary">
          이름 추천은 무료, 레포트는 고른 이름만큼만 결제해요.
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-card border border-border bg-surface p-5 shadow-[var(--shadow-card)]">
          <p className="text-body font-semibold text-text-primary">이름 추천 목록</p>
          <p className="mt-2 text-title-lg font-bold text-text-primary">무료</p>
          <p className="mt-2 text-body-sm leading-6 text-text-secondary">
            이름·한자·뜻을 20개씩, 더보기로 계속 받아볼 수 있어요.
          </p>
        </div>
        <div className="rounded-card border border-brand-600 bg-brand-50 p-5 shadow-[var(--shadow-card)]">
          <p className="text-body font-semibold text-brand-800">작명 레포트</p>
          <p className="mt-2 text-title-lg font-bold text-text-primary">
            {unitPrice !== null ? won(unitPrice) : "-"}
            <span className="ml-1 text-body-sm font-medium text-text-secondary">/ 이름 1개</span>
          </p>
          <p className="mt-2 text-body-sm leading-6 text-text-secondary">
            사주풀이와 이름별 해설·강점을 담아드려요.<br /> 한 번에 최대 {NAMING_SELECTION_MAX}개까지 고를 수 있어요.
          </p>
        </div>
      </div>

      {unitPrice !== null && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {EXAMPLE_COUNTS.map((count) => (
            <div key={count} className="rounded-control border border-border bg-surface px-3 py-3 text-center">
              <p className="text-caption text-text-secondary">{count}개 선택</p>
              <p className="mt-0.5 text-body-lg font-semibold text-text-primary">{won(computeNamingPrice(count, unitPrice))}</p>
            </div>
          ))}
        </div>
      )}

      <ul className="mt-5 flex flex-col gap-1.5 text-caption leading-6 text-text-secondary">
        <li>· 결제수단: 카드·애플페이·페이코·가상계좌·휴대폰결제</li>
        <li>· 할인코드는 결제 화면에서 입력할 수 있어요.</li>
        <li>· 레포트를 받은 뒤에도 추천 목록으로 돌아가 다른 이름을 더 고를 수 있어요.</li>
      </ul>
    </section>
  );
}
