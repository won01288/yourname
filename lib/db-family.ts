// 가족 조화 작명 서비스(CLAUDE.md 0.7) — family_price_tier/family_naming_result 전용 DB 접근.
// lib/db-auth.ts·lib/db-payment.ts와 동일하게 getDbClient()(lib/db.ts)를 재사용한다. payment_order를
// 다루는 함수는 두 상품(naming/family_naming)이 테이블을 공유하므로 lib/db-payment.ts에 그대로
// 두고 productType 파라미터만 추가했다(5장) — 여기서는 family 전용 테이블 두 개만 다룬다.

import { getDbClient } from "./db";
import type { CandidateCount } from "./naming/config";
import type { PriceTier } from "./payment/types";

function isCandidateCount(value: number): value is CandidateCount {
  return Number.isInteger(value) && value >= 1 && value <= 10;
}

function rowToPriceTier(row: Record<string, unknown>): PriceTier {
  const candidateCount = row.candidate_count as number;
  if (!isCandidateCount(candidateCount)) {
    throw new Error(`family_price_tier에 알 수 없는 candidate_count가 있습니다: ${candidateCount}`);
  }
  return { candidateCount, price: row.price as number, updatedAt: row.updated_at as string };
}

// family_price_tier 테이블 -------------------------------------------------

export async function getFamilyPriceTiers(): Promise<PriceTier[]> {
  const client = getDbClient();
  const result = await client.execute(
    "SELECT candidate_count, price, updated_at FROM family_price_tier ORDER BY candidate_count ASC"
  );
  return result.rows.map((row) => rowToPriceTier(row as unknown as Record<string, unknown>));
}

export async function getFamilyPriceForCandidateCount(candidateCount: CandidateCount): Promise<number | null> {
  const client = getDbClient();
  const result = await client.execute({
    sql: "SELECT price FROM family_price_tier WHERE candidate_count = ?",
    args: [candidateCount],
  });
  if (result.rows.length === 0) return null;
  return (result.rows[0] as unknown as Record<string, unknown>).price as number;
}

// 관리자 전용 — 호출부(app/admin/pricing)가 isAdminUser를 이미 확인했다고 가정한다.
export async function updateFamilyPriceTier(candidateCount: CandidateCount, price: number): Promise<void> {
  const client = getDbClient();
  await client.execute({
    sql: `UPDATE family_price_tier SET price = ?, updated_at = CURRENT_TIMESTAMP WHERE candidate_count = ?`,
    args: [price, candidateCount],
  });
}

// family_naming_result 테이블 -----------------------------------------------
// naming_result(lib/db-auth.ts)와 동일한 패턴: result JSON에 LLM report까지 verbatim 저장, 30일간만
// 재조회 가능(조회 시점 expires_at 필터). v1은 "더 추천받기"(parent 컬럼) 개념이 없다.

export interface FamilyNamingResultRow {
  id: number;
  requestPayload: string;
  result: string;
  createdAt: string;
  expiresAt: string;
  /** "같은 사주로 더 추천받기" 세션의 루트 family_naming_result.id. NULL이면 이 행 자체가 루트
   * (star topology — 체인이 아님, naming_result.parentNamingResultId와 동일한 패턴, Phase 22). */
  parentFamilyNamingResultId: number | null;
}

function rowToFamilyNamingResult(row: Record<string, unknown>): FamilyNamingResultRow {
  return {
    id: row.id as number,
    requestPayload: row.request_payload as string,
    result: row.result as string,
    createdAt: row.created_at as string,
    expiresAt: row.expires_at as string,
    parentFamilyNamingResultId: (row.parent_family_naming_result_id as number | null) ?? null,
  };
}

export async function saveFamilyNamingResult(
  userId: number,
  requestPayload: unknown,
  result: unknown,
  // "같은 사주로 더 추천받기"(Phase 22) — 이 결과가 어느 세션의 추가 라운드인지. 세션의 루트 id를
  // 그대로 전달한다(호출부가 이미 resolveFamilySessionRootId로 해석해 둔 값). 최초 생성이면
  // null(기본값, 기존 호출부와 하위호환).
  parentFamilyNamingResultId: number | null = null
): Promise<number> {
  const client = getDbClient();
  const inserted = await client.execute({
    sql: `INSERT INTO family_naming_result (user_id, request_payload, result, expires_at, parent_family_naming_result_id)
          VALUES (?, ?, ?, datetime('now', '+30 days'), ?)`,
    args: [userId, JSON.stringify(requestPayload), JSON.stringify(result), parentFamilyNamingResultId],
  });
  return Number(inserted.lastInsertRowid);
}

export async function listFamilyNamingResultsByUser(userId: number): Promise<FamilyNamingResultRow[]> {
  const client = getDbClient();
  const result = await client.execute({
    sql: `SELECT id, request_payload, result, created_at, expires_at, parent_family_naming_result_id
          FROM family_naming_result
          WHERE user_id = ? AND expires_at > CURRENT_TIMESTAMP
          ORDER BY created_at DESC`,
    args: [userId],
  });
  return result.rows.map((row) => rowToFamilyNamingResult(row as unknown as Record<string, unknown>));
}

export async function getFamilyNamingResultById(id: number, userId: number): Promise<FamilyNamingResultRow | null> {
  const client = getDbClient();
  const result = await client.execute({
    sql: `SELECT id, request_payload, result, created_at, expires_at, parent_family_naming_result_id
          FROM family_naming_result
          WHERE id = ? AND user_id = ? AND expires_at > CURRENT_TIMESTAMP`,
    args: [id, userId],
  });
  if (result.rows.length === 0) return null;
  return rowToFamilyNamingResult(result.rows[0] as unknown as Record<string, unknown>);
}

export async function deleteFamilyNamingResult(id: number, userId: number): Promise<boolean> {
  const client = getDbClient();
  const result = await client.execute({
    sql: `DELETE FROM family_naming_result WHERE id = ? AND user_id = ?`,
    args: [id, userId],
  });
  return result.rowsAffected > 0;
}

// "같은 사주로 더 추천받기"(Phase 22) — 대상 family_naming_result의 소유권+만료를 확인하며 세션의
// 루트 id를 반환한다. lib/db-auth.ts의 resolveNamingSessionRootId와 동일한 패턴.
export async function resolveFamilySessionRootId(id: number, userId: number): Promise<number | null> {
  const row = await getFamilyNamingResultById(id, userId);
  if (!row) return null;
  return row.parentFamilyNamingResultId ?? row.id;
}

// 세션(루트 + 모든 추가 라운드) 전체를 한 방 쿼리로 가져온다 — lib/db-auth.ts의
// getNamingSessionResults와 동일한 패턴(star topology라 체인을 따라갈 필요가 없음).
export async function getFamilySessionResults(rootId: number, userId: number): Promise<FamilyNamingResultRow[]> {
  const client = getDbClient();
  const result = await client.execute({
    sql: `SELECT id, request_payload, result, created_at, expires_at, parent_family_naming_result_id
          FROM family_naming_result
          WHERE user_id = ? AND (id = ? OR parent_family_naming_result_id = ?) AND expires_at > CURRENT_TIMESTAMP
          ORDER BY created_at ASC`,
    args: [userId, rootId, rootId],
  });
  return result.rows.map((row) => rowToFamilyNamingResult(row as unknown as Record<string, unknown>));
}

// 관리자 회원관리(app/admin/users) 전용 — 만료 필터 없이 전 회원의 가족 조화 작명 결과를 조회한다
// (listAllNamingResultsForAdmin과 동일한 이유, lib/db-auth.ts 참고).
export async function listAllFamilyNamingResultsForAdmin(): Promise<(FamilyNamingResultRow & { userId: number })[]> {
  const client = getDbClient();
  const result = await client.execute(
    `SELECT id, user_id, request_payload, result, created_at, expires_at, parent_family_naming_result_id
     FROM family_naming_result ORDER BY created_at DESC`
  );
  return result.rows.map((row) => {
    const record = row as unknown as Record<string, unknown>;
    return { ...rowToFamilyNamingResult(record), userId: record.user_id as number };
  });
}
