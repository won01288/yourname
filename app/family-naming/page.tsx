import { notFound } from "next/navigation";
import FamilyNamingWizardClient from "./FamilyNamingWizardClient";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { getInProgressOrder } from "@/lib/db-payment";
import { resolveFamilySessionRootId, getFamilySessionResults } from "@/lib/db-family";
import type { FamilyNameApiResult, FamilyNameRequestPayload } from "@/app/lib/family-name-client";

// CLAUDE.md 0.7 — app/naming/page.tsx와 동일한 구조. 위저드 화면 자체는 비로그인도 볼 수 있지만,
// 최종 제출은 로그인이 필요하다(app/api/family-name/route.ts가 401로 실제 강제).
//
// "같은 사주로 더 추천받기"(Phase 22) — app/naming/page.tsx의 moreMode와 동일한 패턴을 그대로
// 옮겼다. /family-naming?more=1&parentId=N 형태로 리포트 하단·마이페이지에서 진입한다.
export default async function FamilyNamingPage({
  searchParams,
}: {
  searchParams: Promise<{ more?: string; parentId?: string }>;
}) {
  if (!FAMILY_NAMING_ENABLED) notFound();
  const user = await getCurrentUser();
  // 결제는 끝났지만 백그라운드에서 여전히 생성 중인 요청이 있으면 위저드가 렌더되기 전에 이미
  // 알아내 첫 페인트부터 로딩 화면만 보이게 한다(app/naming/page.tsx와 동일한 이유).
  const inProgressOrder = user ? await getInProgressOrder(user.id, "family_naming") : null;

  let moreMode: {
    parentFamilyNamingResultId: number;
    moreAvailableCount: number;
    prefillPayload: FamilyNameRequestPayload;
  } | null = null;
  if (!inProgressOrder && user) {
    const params = await searchParams;
    const parentIdRaw = Number(params.parentId);
    if (params.more === "1" && Number.isInteger(parentIdRaw)) {
      const rootId = await resolveFamilySessionRootId(parentIdRaw, user.id);
      if (rootId !== null) {
        const sessionRows = await getFamilySessionResults(rootId, user.id);
        const rootRow = sessionRows.find((row) => row.id === rootId);
        const latestRow = sessionRows[sessionRows.length - 1]; // ORDER BY created_at ASC
        if (rootRow && latestRow) {
          const latestResult = JSON.parse(latestRow.result) as FamilyNameApiResult;
          const moreAvailableCount = latestResult.moreAvailableCount ?? 0;
          if (moreAvailableCount > 0) {
            moreMode = {
              parentFamilyNamingResultId: rootId,
              moreAvailableCount,
              prefillPayload: JSON.parse(rootRow.requestPayload) as FamilyNameRequestPayload,
            };
          }
        }
      }
    }
  }

  return (
    <FamilyNamingWizardClient
      isLoggedIn={Boolean(user)}
      isAdmin={isAdminUser(user)}
      inProgressOrder={inProgressOrder}
      moreMode={moreMode}
    />
  );
}
