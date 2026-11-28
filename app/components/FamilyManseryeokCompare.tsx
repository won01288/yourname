import type { Manseryeok, ManseryeokPillar } from "@/lib/naming/types";
import { elementTintStyle } from "@/app/lib/element-style";

// CLAUDE.md 0.7 — "세 사람의 것을 한눈에 비교" 요청(2026.8.16)에 대응해 신설한 비교 전용 컴포넌트.
// 기존 ManseryeokTable(app/naming·app/score가 쓰는 1인분 4열 카드)을 그대로 3벌 쌓으면(Tailwind의
// sm: 접두사가 컨테이너가 아니라 뷰포트 기준이라) 좁은 열 안에서 4열이 강제로 눌려 보이는 문제가
// 있어, 이 컴포넌트는 그 컴포넌트를 재사용하지 않고 "4열(시주·일주·월주·년주) × 3행(자녀·아빠·엄마)"
// 매트릭스로 새로 그린다 — 사용자가 요청한 "만세력은 4열 구성을 지킬 것"을 열 헤더로 그대로
// 지키면서, 행으로 3명을 나란히 둬 같은 기둥(예: 일주)을 세로로 바로 비교할 수 있게 한다.
// 표시하는 사실(천간·지지·십신·공망·정기 지장간)은 전부 ManseryeokTable과 동일한 lib/naming/
// manseryeok.ts 계산 결과를 그대로 옮긴 것뿐이다(2.1 — 새 판정 없음).

interface FamilyManseryeokCompareProps {
  rows: Array<{ label: string; manseryeok: Manseryeok }>;
}

const PILLAR_KEYS: Array<keyof Pick<Manseryeok, "hour" | "day" | "month" | "year">> = ["hour", "day", "month", "year"];
const PILLAR_LABELS: Record<(typeof PILLAR_KEYS)[number], string> = {
  hour: "시주",
  day: "일주",
  month: "월주",
  year: "년주",
};

function CompactPillarCell({ pillar }: { pillar: ManseryeokPillar }) {
  const mainHidden = pillar.hiddenStems.find((h) => h.isMain);
  return (
    <td className="p-1 align-top sm:p-1.5">
      <div className="flex flex-col gap-1">
        <div className="rounded-control py-1.5 text-center" style={elementTintStyle(pillar.stem.element)}>
          <p className="text-title-sm font-bold leading-none sm:text-title">{pillar.stem.hanja}</p>
          <p className="mt-1 truncate px-0.5 text-[9px] font-medium opacity-80 sm:text-[10px]">{pillar.stem.tenGod}</p>
        </div>
        <div
          className="relative rounded-control py-1.5 text-center"
          style={elementTintStyle(pillar.branch.element)}
        >
          {pillar.branch.isVoid && (
            <span className="absolute -right-1 -top-1 rounded-control border border-dashed border-[var(--status-alert)] bg-[var(--bg-surface)] px-0.5 text-[7px] font-semibold leading-tight text-[var(--status-alert)]">
              공망
            </span>
          )}
          <p className="text-title-sm font-bold leading-none sm:text-title">{pillar.branch.hanja}</p>
          <p className="mt-1 truncate px-0.5 text-[9px] font-medium opacity-80 sm:text-[10px]">{pillar.branch.tenGod}</p>
        </div>
      </div>
      {mainHidden && (
        <p className="mt-1 truncate text-center text-[9px] text-text-secondary sm:text-[10px]">
          지장간 정기 {mainHidden.stem}({mainHidden.reading})
        </p>
      )}
    </td>
  );
}

export default function FamilyManseryeokCompare({ rows }: FamilyManseryeokCompareProps) {
  return (
    <section className="relative mb-8 overflow-x-auto rounded-card border border-border bg-surface p-4 shadow-[var(--shadow-elevated)] sm:p-8">
      {/* design.md 4장 — 핵심 카드 상단 액센트 바 */}
      <div className="-mx-4 -mt-4 mb-5 h-[3px] rounded-t-card bg-gradient-to-r from-brand-400 to-brand-600 sm:-mx-8 sm:-mt-8" />
      <h2 className="mb-1 text-title-sm font-semibold text-text-primary">세 사람의 만세력 비교</h2>
      <p className="mb-4 text-caption text-text-secondary">
        같은 기둥끼리 세로로 비교해 보세요. 각자의 지장간 전체·오행 분포는 아래 상세 보기에서 확인할 수 있어요.
      </p>
      <table className="w-full table-fixed border-collapse text-center">
        <thead>
          <tr>
            <th scope="col" className="w-10 pb-2 text-left text-micro font-semibold text-text-secondary sm:w-20" />
            {PILLAR_KEYS.map((key) => (
              <th key={key} scope="col" className="pb-2 text-micro font-semibold text-text-secondary">
                {PILLAR_LABELS[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, manseryeok }) => (
            <tr key={label} className="border-t border-border">
              <th scope="row" className="py-2 pr-1 text-left text-body-sm font-semibold text-text-primary sm:pr-2">
                {label}
              </th>
              {PILLAR_KEYS.map((key) => (
                <CompactPillarCell key={key} pillar={manseryeok[key]} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
