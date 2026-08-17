"use client";

import { useRouter } from "next/navigation";
import FamilyResultsDashboard from "@/app/components/FamilyResultsDashboard";
import type { FamilyNameApiResult, FamilyNameRequestPayload } from "@/app/lib/family-name-client";

export default function FamilyNamingDetailClient({
  data,
  requestPayload,
}: {
  data: FamilyNameApiResult;
  requestPayload: FamilyNameRequestPayload;
}) {
  const router = useRouter();
  return (
    <FamilyResultsDashboard
      data={data}
      onRestart={() => router.push("/mypage")}
      restartLabel="마이페이지로"
      searchPayload={requestPayload}
    />
  );
}
