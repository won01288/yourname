import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { FAMILY_NAMING_ENABLED } from "@/lib/features";
import { getFamilyNamingResultById } from "@/lib/db-family";
import type { FamilyNameApiResult, FamilyNameRequestPayload } from "@/app/lib/family-name-client";
import FamilyNamingDetailClient from "./FamilyNamingDetailClient";

// CLAUDE.md 0.7 — app/mypage/naming/[id]/page.tsx와 동일한 패턴.
export default async function MyPageFamilyNamingDetail({ params }: { params: Promise<{ id: string }> }) {
  if (!FAMILY_NAMING_ENABLED) notFound();
  const { id } = await params;

  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/mypage/family-naming/${id}`)}`);
  }

  const numericId = Number(id);
  if (!Number.isInteger(numericId)) {
    notFound();
  }

  const row = await getFamilyNamingResultById(numericId, user.id);
  if (!row) {
    notFound();
  }

  const data = JSON.parse(row.result) as FamilyNameApiResult;
  data.familyNamingResultId = numericId;
  const requestPayload = JSON.parse(row.requestPayload) as FamilyNameRequestPayload;
  return <FamilyNamingDetailClient data={data} requestPayload={requestPayload} />;
}
