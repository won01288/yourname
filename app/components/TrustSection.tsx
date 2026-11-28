import ManseryeokTable from "./ManseryeokTable";
import ElementDistributionChart from "./ElementDistributionChart";
import { SAMPLE_ELEMENT_DISTRIBUTION, SAMPLE_MANSERYEOK, SAMPLE_DAY_STEM } from "@/app/lib/landing-sample-data";

// 전통 작명학의 다섯 기준 — 실제 엔진(CLAUDE.md 3장)이 모든 후보에 적용하는 것만 적는다.
// 과장 금지: 자원오행은 부수 배속표가 부분적이고(3.5), 인명용 한자는 9,063자 적재(4.1) 기준이다.
const METHODS = [
  { name: "사주 · 용신", body: "만세력으로 사주팔자를 세우고, 신강·신약을 따져 부족한 기운(용신)을 찾습니다." },
  { name: "발음오행", body: "성과 이름의 첫소리가 서로를 살리는 상생의 흐름인지 확인합니다." },
  { name: "수리사격", body: "한자 획수로 원·형·이·정 네 격을 계산해 81수리 길흉과 대조합니다." },
  { name: "자원오행", body: "한자 부수에 담긴 오행이 용신을 채워주는지 살핍니다." },
  { name: "인명용 한자", body: "인명용 한자 9,063자를 기준으로, 이름에 어울리지 않는 글자는 걸러냅니다." },
];

// design.md 3.9 — 랜딩 "정통 작명법" 섹션. 2026.11.28 스토리라인 개편: 기존 "AI가 하지 않는 것 vs
// 코드가 하는 것" 대비(기술 구현 강조)를 걷어내고, ① 전통 작명학의 기준을 빠짐없이 적용한다 →
// ② 그 결과를 AI가 이야기로 풀어 가치를 극대화한다는 흐름으로 바꿨다. "판단은 작명법이, 설명은
// AI가"라는 마지막 문장은 CLAUDE.md 2.3(LLM은 판정하지 않고 확정된 사실만 서술)을 사용자 언어로
// 옮긴 것이다. 실제 ManseryeokTable/ElementDistributionChart를 예시 사주로 재사용하는 것은 그대로.
export default function TrustSection() {
  return (
    <section className="border-y border-border bg-surface-muted">
      <div className="mx-auto w-full max-w-3xl px-6 py-16 sm:py-24">
        <div className="mx-auto max-w-xl text-center sm:text-left">
          <p className="flex items-center justify-center gap-2 text-caption font-bold tracking-wide text-brand-600 sm:justify-start">
            <span aria-hidden="true" className="h-[2px] w-[18px] bg-brand-600" />
            정통 작명법
          </p>
          <h2 className="mt-3 text-display-sm font-extrabold leading-tight tracking-tight text-text-primary sm:text-display">
            작명의 원칙,
            <br />
            하나도 빠짐없이
          </h2>
          <p className="mt-4 text-body-lg leading-7 text-text-secondary">
            모든 이름 후보에 전통 작명의 다섯 가지 기준을 빠짐없이 적용합니다.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 md:items-stretch">
          <ol className="flex flex-col gap-2.5">
            {METHODS.map((m, i) => (
              <li
                key={m.name}
                className="flex items-start gap-3 rounded-control border border-border bg-surface px-4 py-3.5 shadow-[var(--shadow-card)]"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-brand-50 text-micro font-bold text-brand-600"
                >
                  {i + 1}
                </span>
                <div>
                  <p className="text-body font-semibold text-text-primary">{m.name}</p>
                  <p className="mt-0.5 text-body-sm leading-6 text-text-secondary">{m.body}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="relative overflow-hidden rounded-card border border-border bg-surface p-5 shadow-[var(--shadow-elevated)] sm:p-6">
            <div className="-mx-5 -mt-5 mb-5 h-[3px] bg-gradient-to-r from-brand-400 to-brand-600 sm:-mx-6 sm:-mt-6" />
            <div className="mb-1 flex items-center justify-between gap-2">
              <h3 className="text-body font-bold text-text-primary">사주 요약 · 예시</h3>
              <span className="inline-flex items-center gap-1.5 rounded-control border border-dashed border-brand-600 px-2.5 py-1 text-micro font-bold text-brand-600">
                오행 분석
              </span>
            </div>
            <ElementDistributionChart distribution={SAMPLE_ELEMENT_DISTRIBUTION} dayStem={SAMPLE_DAY_STEM} />
          </div>
        </div>

        <div className="mt-4">
          <ManseryeokTable manseryeok={SAMPLE_MANSERYEOK} />
        </div>
        <p className="-mt-4 text-center text-caption text-text-secondary">
          * 예시 사주로 만든 실제 레포트 화면입니다.
        </p>

        {/* 스토리라인의 두 번째 축 — 작명법이 확정한 결과를 AI가 이야기로 풀어 가치를 더한다. */}
        <div className="mt-10 rounded-card border border-border bg-surface p-6 text-center shadow-[var(--shadow-card)] sm:p-8 sm:text-left">
          <p className="text-caption font-bold tracking-wide text-brand-600">그리고, AI가 더합니다</p>
          <h3 className="mt-2 text-title font-extrabold leading-snug text-text-primary sm:text-title-lg">
            숫자와 한자 속 의미를,
            <br />
            한 편의 이야기로
          </h3>
          <p className="mt-3 text-body leading-7 text-text-secondary">
            판단은 작명법이, 설명은 AI가 맡습니다. 사주풀이와 한자 뜻, 이름이 어울리는 이유를 쉽게
            풀어드려요.
          </p>
        </div>
      </div>
    </section>
  );
}
