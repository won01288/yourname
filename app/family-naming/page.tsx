import FamilyNamingWizardClient from "./FamilyNamingWizardClient";
import { getCurrentUser, isAdminUser } from "@/lib/auth";
import { getInProgressOrder } from "@/lib/db-payment";

// CLAUDE.md 0.7 — app/naming/page.tsx와 동일한 구조. 위저드 화면 자체는 비로그인도 볼 수 있지만,
// 최종 제출은 로그인이 필요하다(app/api/family-name/route.ts가 401로 실제 강제). "더 추천받기"
// (more/parentId) 개념은 v1 범위 밖이라 이 페이지에는 없다.
export default async function FamilyNamingPage() {
  const user = await getCurrentUser();
  // 결제는 끝났지만 백그라운드에서 여전히 생성 중인 요청이 있으면 위저드가 렌더되기 전에 이미
  // 알아내 첫 페인트부터 로딩 화면만 보이게 한다(app/naming/page.tsx와 동일한 이유).
  const inProgressOrder = user ? await getInProgressOrder(user.id, "family_naming") : null;

  return <FamilyNamingWizardClient isLoggedIn={Boolean(user)} isAdmin={isAdminUser(user)} inProgressOrder={inProgressOrder} />;
}
