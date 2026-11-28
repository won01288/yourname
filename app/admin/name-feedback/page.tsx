import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import {
  forbidHanjaByAdmin,
  getHanjaForbiddenStatus,
  listMeaningReportsForAdmin,
  resolveMeaningReport,
} from "@/lib/db-name-feedback";
import PageHero from "@/app/components/PageHero";
import ConfirmSubmitButton from "@/app/components/ConfirmSubmitButton";

// 관리자 "뜻이 이상해요" 신고 관리(CLAUDE.md 0.9). 모든 사용자가 미리보기에서 "뜻이 이상해요"로
// 삭제한 이름을 모아 보고, 관리자가 특정 한자 1자를 불용문자로 최종 확정하면 hanja.is_forbidden이
// 켜져 이후 누구에게도 그 한자가 든 이름이 추천되지 않는다. /admin/pricing과 같은 Server Action 패턴.

async function forbidHanjaAction(formData: FormData) {
  "use server";
  if (!isAdminUser(await getCurrentUser())) return;
  const char = String(formData.get("char") ?? "");
  // 한자 1자(서로게이트 쌍 포함)만 허용한다.
  if (Array.from(char).length !== 1) return;
  await forbidHanjaByAdmin(char);
  revalidatePath("/admin/name-feedback");
}

async function resolveReportAction(formData: FormData) {
  "use server";
  if (!isAdminUser(await getCurrentUser())) return;
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await resolveMeaningReport(id);
  revalidatePath("/admin/name-feedback");
}

function formatDateTime(iso: string): string {
  const date = new Date(iso.includes("T") ? iso : `${iso.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

interface CharSummary {
  char: string;
  hun: string | null;
  readings: Set<string>;
  count: number;
  names: Set<string>;
}

export default async function AdminNameFeedbackPage() {
  const currentUser = await getCurrentUser();
  if (!isAdminUser(currentUser)) {
    notFound();
  }

  const reports = await listMeaningReportsForAdmin();
  const openReports = reports.filter((r) => r.resolvedAt === null);

  // 미처리 신고에 등장한 한자별 집계 — 신고 수가 많은 한자부터.
  const summaryMap = new Map<string, CharSummary>();
  for (const report of openReports) {
    for (const h of report.hanja) {
      const entry = summaryMap.get(h.char) ?? { char: h.char, hun: h.hun, readings: new Set(), count: 0, names: new Set() };
      entry.count += 1;
      entry.readings.add(h.reading);
      entry.names.add(report.hangul);
      if (!entry.hun && h.hun) entry.hun = h.hun;
      summaryMap.set(h.char, entry);
    }
  }
  const summaries = [...summaryMap.values()].sort((a, b) => b.count - a.count);
  const allChars = [...new Set(reports.flatMap((r) => r.hanja.map((h) => h.char)))];
  const status = await getHanjaForbiddenStatus(allChars);

  return (
    <main className="flex flex-1 flex-col">
      <PageHero
        eyebrow="관리자"
        title="이름 뜻 신고 관리"
        description={`"뜻이 이상해요" 신고 총 ${reports.length}건 · 미처리 ${openReports.length}건`}
      />

      <section className="mx-auto w-full max-w-3xl px-6 pb-10">
        <h2 className="mb-1 text-title-sm font-semibold text-text-primary">한자별 미처리 신고</h2>
        <p className="mb-4 text-body-sm leading-6 text-text-secondary">
          불용문자로 등록하면 그 한자가 들어간 이름은 모든 사용자에게 더 이상 추천되지 않고, 그 한자가 든 미처리
          신고는 처리 완료로 바뀝니다. 되돌리려면 DB에서 직접 수정해야 합니다.
        </p>
        {summaries.length === 0 ? (
          <p className="rounded-card border border-border bg-surface p-6 text-center text-body-sm text-text-secondary">
            미처리 신고가 없습니다.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {summaries.map((s) => {
              const forbidden = status.get(s.char)?.isForbidden ?? false;
              const label = `${s.hun ?? "(훈 없음)"} ${[...s.readings].join("/")}`;
              return (
                <li
                  key={s.char}
                  className="flex items-center gap-4 rounded-card border border-border bg-surface p-4 shadow-[var(--shadow-card)]"
                >
                  <span className="text-[28px] leading-none text-text-primary">{s.char}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium text-text-primary">
                      {label}
                      <span className="ml-2 text-caption font-normal text-text-secondary">신고 {s.count}건</span>
                    </p>
                    <p className="mt-0.5 truncate text-caption text-text-secondary">이름: {[...s.names].join(", ")}</p>
                  </div>
                  {forbidden ? (
                    <span className="shrink-0 text-caption font-medium text-text-secondary">이미 불용문자</span>
                  ) : (
                    <form action={forbidHanjaAction} className="shrink-0">
                      <input type="hidden" name="char" value={s.char} />
                      <ConfirmSubmitButton
                        message={`'${s.char}'(${label})를 불용문자로 등록할까요? 이 한자가 든 이름은 모든 사용자에게 더 이상 추천되지 않습니다.`}
                        className="rounded-control bg-[var(--status-alert)] px-3 py-2 text-body-sm font-medium text-white transition-all hover:brightness-110"
                      >
                        불용문자 등록
                      </ConfirmSubmitButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mx-auto w-full max-w-3xl px-6 pb-16">
        <h2 className="mb-4 text-title-sm font-semibold text-text-primary">전체 신고 내역</h2>
        {reports.length === 0 ? (
          <p className="rounded-card border border-border bg-surface p-6 text-center text-body-sm text-text-secondary">
            신고 내역이 없습니다.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {reports.map((r) => (
              <li
                key={r.id}
                className={`flex items-center gap-4 rounded-card border border-border p-4 ${
                  r.resolvedAt ? "bg-surface-muted opacity-70" : "bg-surface"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-body-lg font-semibold text-text-primary">
                    {r.hangul}
                    <span className="ml-2 font-normal">
                      {r.surnameHanja}
                      {r.hanja.map((h) => h.char).join("")}
                    </span>
                  </p>
                  <p className="mt-0.5 text-caption text-text-secondary">
                    {r.hanja
                      .map((h) => `${h.char} ${h.hun ?? ""} ${h.reading}${status.get(h.char)?.isForbidden ? " (불용)" : ""}`)
                      .join(" · ")}
                  </p>
                  <p className="mt-0.5 text-micro text-text-secondary">
                    {r.userEmail ?? "(탈퇴 회원)"} · {formatDateTime(r.createdAt)}
                    {r.resolvedAt && ` · 처리 완료 ${formatDateTime(r.resolvedAt)}`}
                  </p>
                </div>
                {!r.resolvedAt && (
                  <form action={resolveReportAction} className="shrink-0">
                    <input type="hidden" name="id" value={r.id} />
                    <button
                      type="submit"
                      className="rounded-control border border-border bg-surface px-3 py-2 text-caption font-medium text-text-secondary transition-colors hover:bg-surface-muted"
                    >
                      문제없음(처리 완료)
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
