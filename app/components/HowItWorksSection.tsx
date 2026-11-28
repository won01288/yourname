const STEPS = [
  { n: "01", title: "생년월일시 입력", body: "태어난 날과 시간, 성씨만 알려주시면 시작됩니다." },
  { n: "02", title: "사주 분석", body: "사주팔자를 세우고 오행의 균형과 부족한 기운(용신)을 찾습니다." },
  { n: "03", title: "작명법 대조", body: "발음오행, 수리사격, 자원오행, 인명용 한자를 하나하나 확인합니다." },
  { n: "04", title: "AI 해설 리포트", body: "확인된 근거를 AI가 사주풀이와 이름 해설로 쉽게 풀어드립니다." },
];

// design.md 3.9 — 실제 파이프라인 순서를 그대로 보여주는 4단계. 번호가 장식이 아니라
// 정보(진행 순서)이므로 넘버링을 쓴다.
export default function HowItWorksSection() {
  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-16 sm:py-24">
      <div className="mx-auto max-w-xl text-center sm:mx-0 sm:text-left">
        <p className="flex items-center justify-center gap-2 text-[12.5px] font-bold tracking-wide text-brand-600 sm:justify-start">
          <span aria-hidden="true" className="h-[2px] w-[18px] bg-brand-600" />
          이렇게 진행됩니다
        </p>
        <h2 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight text-text-primary sm:text-[36px]">
          입력부터 리포트까지, 네 단계
        </h2>
      </div>

      {/* 2026.11.28 — 모바일(1열)에서 단계마다 배지·제목·본문이 세로로 쌓여 공백이 컸다(사용자 피드백).
          모바일은 배지를 왼쪽에 두는 가로 배치 + 여백 축소로 단계당 높이를 줄이고, 4열(sm+)은 기존 세로 배치 유지. */}
      <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-card border border-border bg-border sm:mt-10 sm:grid-cols-4">
        {STEPS.map((step) => (
          <div key={step.n} className="flex items-start gap-3.5 bg-surface px-5 py-4 sm:flex-col sm:gap-2.5 sm:p-6">
            {/* 2026.11.28 — 외곽선 대형 숫자 대신 인주색 연한 원형 배지로(랜딩 "차분·귀여움" 개편). */}
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[12.5px] font-bold text-brand-600 sm:h-9 sm:w-9 sm:text-[13px]"
            >
              {step.n}
            </span>
            <div className="flex min-w-0 flex-col gap-1 sm:gap-2.5">
              <h3 className="text-[15px] font-bold leading-8 text-text-primary sm:mt-1 sm:leading-normal">{step.title}</h3>
              <p className="text-[13px] leading-[1.6] text-text-secondary sm:leading-6">{step.body}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
