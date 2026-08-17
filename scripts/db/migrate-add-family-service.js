// 가족 조화 작명 서비스(CLAUDE.md 0.7, 신규) — family_price_tier/family_naming_result 테이블 신설
// + payment_order에 product_type/family_naming_result_id 컬럼 추가.
// 페이앱 웹훅이 var1(=payment_order.id) 정수 하나만으로 주문을 식별하므로, 완전히 별도 결제
// 테이블을 두는 대신 기존 payment_order를 product_type 컬럼으로 공유한다(id 충돌 방지).
// 기존 프로덕션 Turso DB에는 스키마 변경이 필요해 schema.sql의 CREATE TABLE IF NOT EXISTS만으로는
// 반영되지 않는다. 전부 멱등(이미 있으면 에러를 무시)하게 작성했다.
// 실행: node scripts/db/migrate-add-family-service.js
const { createClient } = require("@libsql/client");
const { loadEnv } = require("./env");

loadEnv();

// 가족 조화 작명은 3인분 계산(사주 3회·LLM 사실 블록 3배)이 들어가는 만큼, 기존 price_tier보다
// 높게 잡았다. 2026.8.17 가격 재조정 — 이름당 단가를 3개=2,400원·5개=2,200원·10개=2,000원으로
// 사용자가 직접 지정했다(개수가 많을수록 이름당 단가가 낮아지는 구조). 최종 금액은 관리자가
// /admin/pricing에서 조정한다 — 이 값은 어디까지나 시딩용 초기값이다.
const DEFAULT_FAMILY_PRICES = [
  { candidateCount: 3, price: 7200 }, // 이름당 2,400원
  { candidateCount: 5, price: 11000 }, // 이름당 2,200원
  { candidateCount: 10, price: 20000 }, // 이름당 2,000원
];

async function addColumnIfMissing(client, table, columnDef, columnName) {
  try {
    await client.execute(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
    console.log(`${table}.${columnName} 컬럼을 추가했습니다.`);
  } catch (err) {
    if (String(err.message ?? err).includes("duplicate column name")) {
      console.log(`${table}.${columnName} 컬럼이 이미 존재합니다 (건너뜀).`);
    } else {
      throw err;
    }
  }
}

async function main() {
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  await client.execute(`
    CREATE TABLE IF NOT EXISTS family_price_tier (
      candidate_count INTEGER PRIMARY KEY CHECK (candidate_count IN (3, 5, 10)),
      price INTEGER NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  console.log("family_price_tier 테이블을 확인/생성했습니다.");

  await client.execute(`
    CREATE TABLE IF NOT EXISTS family_naming_result (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      request_payload TEXT NOT NULL,
      result TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT NOT NULL
    )
  `);
  console.log("family_naming_result 테이블을 확인/생성했습니다.");

  await client.execute(
    "CREATE INDEX IF NOT EXISTS idx_family_naming_result_user_id ON family_naming_result(user_id)"
  );

  // ALTER TABLE로 추가하는 컬럼이라 CHECK 제약은 걸지 않는다(기존 discount_code/pay_type 마이그레이션과
  // 동일한 관례) — 검증은 lib/db-payment.ts의 isProductType()이 애플리케이션 코드에서 한다.
  await addColumnIfMissing(client, "payment_order", "product_type TEXT NOT NULL DEFAULT 'naming'", "product_type");
  await addColumnIfMissing(client, "payment_order", "family_naming_result_id INTEGER", "family_naming_result_id");

  for (const { candidateCount, price } of DEFAULT_FAMILY_PRICES) {
    await client.execute({
      sql: "INSERT OR IGNORE INTO family_price_tier (candidate_count, price) VALUES (?, ?)",
      args: [candidateCount, price],
    });
  }
  console.log(
    "family_price_tier 기본 가격을 시딩했습니다(이미 있으면 건너뜀): 3개=7200원, 5개=11000원, 10개=20000원."
  );

  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
