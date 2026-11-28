const STEPS = [
  { n: "01", title: "생년월일시 입력", body: "태어난 날과 시간, 성씨만 있으면 돼요." },
  { n: "02", title: "이름 무료 추천", body: "사주와 작명법을 통과한 이름을 무료로 보여드려요." },
  { n: "03", title: "마음에 드는 이름 선택", body: "고른 이름만큼만 결제해요." },
  { n: "04", title: "AI 해설 레포트", body: "사주풀이와 이름별 해설을 쉽게 풀어드려요." },
];

// design.md 3.9 — 실제 파이프라인 순서를 그대로 보여주는 4단계. 번호가 장식이 아니라
// 정보(진행 순서)이므로 넘버링을 쓴다.
export default function HowItWorksSection() {
  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-16 sm:py-24">
      <div className="mx-auto max-w-xl text-center sm:mx-0 sm:text-left">
        <p className="flex items-center justify-center gap-2 text-caption font-bold tracking-wide text-brand-600 sm:justify-start">
          <span aria-hidden="true" className="h-[2px] w-[18px] bg-brand-600" />
          이렇게 진행됩니다
        </p>
        <h2 className="mt-3 text-display-sm font-extrabold leading-tight tracking-tight text-text-primary sm:text-display">
          입력부터 레포트까지, 네 단계
        </h2>
      </div>

      {/* 2026.11.28 — 모바일(1열)에서 단계마다 배지·제목·본문이 세로로 쌓여 공백이 컸다(사용자 피드백).
          모바일은 배지를 왼쪽에 두는 가로 배치 + 여백 축소로 단계당 높이를 줄이고, 4열(sm+)은 기존 세로 배치 유지. */}
      <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-border bg-border sm:mt-10 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((step) => (
          <div key={step.n} className="flex items-start gap-3.5 bg-surface px-5 py-4 sm:px-6 sm:py-5 lg:flex-col lg:gap-2.5 lg:p-6">
            {/* 2026.11.28 — 외곽선 대형 숫자 대신 인주색 연한 원형 배지로(랜딩 "차분·귀여움" 개편). */}
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-caption font-bold text-brand-600 sm:h-9 sm:w-9 sm:text-body-sm"
            >
              {step.n}
            </span>
            <div className="flex min-w-0 flex-col gap-1 lg:gap-2.5">
              <h3 className="text-body-lg font-bold leading-8 text-text-primary lg:mt-1 lg:leading-normal">{step.title}</h3>
              <p className="text-body-sm leading-[1.6] text-text-secondary sm:leading-6">{step.body}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
