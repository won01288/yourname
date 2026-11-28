// 프리미엄 작명 미리보기 "이름 삭제" 피드백(CLAUDE.md 0.9). 사용자가 미리보기 타일에서 이름을
// 삭제하며 남긴 사유("뜻이 이상해요"/"마음에 안 들어요")를 기록한다. 두 사유 모두 그 이름을
// 해당 사용자에게 다시 추천하지 않는 근거가 되고, "뜻이 이상해요"는 관리자 화면에서 모아 보고
// 특정 한자를 불용문자(hanja.is_forbidden)로 확정하는 데 쓴다. FK 없음(기존 관례와 동일).

import { getDbClient } from "./db";

export type NameFeedbackReason = "meaning" | "dislike";

export interface NameFeedbackHanja {
  char: string;
  hun: string | null;
  /** 이 이름에서 그 한자가 읽힌 음(이름의 해당 음절). */
  reading: string;
}

export async function recordNameFeedback(params: {
  userId: number;
  previewId: number;
  hangul: string;
  gender: string;
  surnameHanja: string;
  hanja: NameFeedbackHanja[];
  reason: NameFeedbackReason;
}): Promise<void> {
  const client = getDbClient();
  await client.execute({
    sql: `INSERT INTO name_feedback (user_id, preview_id, hangul, gender, surname_hanja, hanja_chars, hanja_detail, reason)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      params.userId,
      params.previewId,
      params.hangul,
      params.gender,
      params.surnameHanja,
      params.hanja.map((h) => h.char).join(""),
      JSON.stringify(params.hanja),
      params.reason,
    ],
  });
}

/** 이 사용자가 삭제한 이름(hangul) — 사유와 무관하게 이후 미리보기에서 제외한다. */
export async function listExcludedHangulByUser(userId: number): Promise<string[]> {
  const client = getDbClient();
  const result = await client.execute({
    sql: `SELECT DISTINCT hangul FROM name_feedback WHERE user_id = ?`,
    args: [userId],
  });
  return result.rows.map((row) => row.hangul as string);
}

// 관리자 화면 --------------------------------------------------------------------

export interface AdminMeaningReportRow {
  id: number;
  userEmail: string | null;
  hangul: string;
  surnameHanja: string;
  hanja: NameFeedbackHanja[];
  resolvedAt: string | null;
  createdAt: string;
}

export interface AdminHanjaStatus {
  isForbidden: boolean;
  forbiddenReason: string | null;
}

function parseHanjaDetail(raw: unknown): NameFeedbackHanja[] {
  try {
    const parsed = JSON.parse((raw as string | null) ?? "[]");
    return Array.isArray(parsed) ? (parsed as NameFeedbackHanja[]) : [];
  } catch {
    return [];
  }
}

/** "뜻이 이상해요" 신고 전체(미처리 먼저, 최신순). */
export async function listMeaningReportsForAdmin(): Promise<AdminMeaningReportRow[]> {
  const client = getDbClient();
  const result = await client.execute(
    `SELECT f.id, u.email AS user_email, f.hangul, f.surname_hanja, f.hanja_detail, f.resolved_at, f.created_at
       FROM name_feedback f
       LEFT JOIN user u ON u.id = f.user_id
      WHERE f.reason = 'meaning'
      ORDER BY (f.resolved_at IS NULL) DESC, f.created_at DESC
      LIMIT 1000`
  );
  return result.rows.map((row) => ({
    id: row.id as number,
    userEmail: (row.user_email as string | null) ?? null,
    hangul: row.hangul as string,
    surnameHanja: row.surname_hanja as string,
    hanja: parseHanjaDetail(row.hanja_detail),
    resolvedAt: (row.resolved_at as string | null) ?? null,
    createdAt: row.created_at as string,
  }));
}

/** 신고에 등장한 한자들의 현재 불용문자 상태. */
export async function getHanjaForbiddenStatus(chars: string[]): Promise<Map<string, AdminHanjaStatus>> {
  const map = new Map<string, AdminHanjaStatus>();
  if (chars.length === 0) return map;
  const client = getDbClient();
  const result = await client.execute({
    sql: `SELECT char, is_forbidden, forbidden_reason FROM hanja WHERE char IN (${chars.map(() => "?").join(",")})`,
    args: chars,
  });
  for (const row of result.rows) {
    map.set(row.char as string, {
      isForbidden: Boolean(row.is_forbidden),
      forbiddenReason: (row.forbidden_reason as string | null) ?? null,
    });
  }
  return map;
}

export const ADMIN_FORBIDDEN_REASON = "사용자 신고(뜻이 이상해요) — 관리자 확정";

/**
 * 관리자가 한자 하나를 불용문자로 확정한다. hanja.is_forbidden을 즉시 켜서 후보 생성 풀
 * (getEligibleHanjaPool)에서 빠지게 하고, hanja_admin_forbidden에도 남겨 seed-hanja.js로
 * hanja 테이블을 다시 적재해도 이 결정이 재적용되게 한다. 그 한자가 들어간 미처리 신고는
 * 함께 처리 완료로 표시한다.
 */
export async function forbidHanjaByAdmin(char: string): Promise<boolean> {
  const client = getDbClient();
  const results = await client.batch(
    [
      {
        sql: `UPDATE hanja SET is_forbidden = 1, forbidden_reason = COALESCE(forbidden_reason, ?) WHERE char = ?`,
        args: [ADMIN_FORBIDDEN_REASON, char],
      },
      {
        sql: `INSERT OR IGNORE INTO hanja_admin_forbidden (char, reason) VALUES (?, ?)`,
        args: [char, ADMIN_FORBIDDEN_REASON],
      },
      {
        sql: `UPDATE name_feedback SET resolved_at = CURRENT_TIMESTAMP
               WHERE reason = 'meaning' AND resolved_at IS NULL AND instr(hanja_chars, ?) > 0`,
        args: [char],
      },
    ],
    "write"
  );
  return results[0].rowsAffected > 0;
}

/** 신고 하나를 조치 없이 처리 완료로 표시한다(문제없다고 판단한 경우). */
export async function resolveMeaningReport(id: number): Promise<void> {
  const client = getDbClient();
  await client.execute({
    sql: `UPDATE name_feedback SET resolved_at = CURRENT_TIMESTAMP WHERE id = ? AND resolved_at IS NULL`,
    args: [id],
  });
}
