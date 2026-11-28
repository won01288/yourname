// 프리미엄 작명 "먼저 둘러보고, 고른 만큼 결제"(CLAUDE.md 0.8, Phase 23) — naming_preview·
// naming_unit_price 테이블 추가 + 이름당 정액 기본값(1,300원) 시딩. 전부 멱등.
// 새 코드가 두 테이블을 참조하므로 배포 전에 실행해야 한다.
// 실행: node scripts/db/migrate-add-naming-preview.js
const { createClient } = require("@libsql/client");
const { loadEnv } = require("./env");

loadEnv();

const DEFAULT_NAMING_UNIT_PRICE = 1300;

async function main() {
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  await client.execute(`CREATE TABLE IF NOT EXISTS naming_preview (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    request_payload TEXT NOT NULL,
    candidates TEXT NOT NULL,
    reported_hangul TEXT NOT NULL DEFAULT '[]',
    has_more INTEGER NOT NULL DEFAULT 1,
    root_naming_result_id INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  )`);
  await client.execute("CREATE INDEX IF NOT EXISTS idx_naming_preview_user_id ON naming_preview(user_id)");
  console.log("naming_preview 테이블을 확인했습니다.");

  await client.execute(`CREATE TABLE IF NOT EXISTS naming_unit_price (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    price INTEGER NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await client.execute({
    sql: "INSERT OR IGNORE INTO naming_unit_price (id, price) VALUES (1, ?)",
    args: [DEFAULT_NAMING_UNIT_PRICE],
  });
  const row = await client.execute("SELECT price FROM naming_unit_price WHERE id = 1");
  console.log(`naming_unit_price 테이블을 확인했습니다 (현재 단가: ${row.rows[0].price}원).`);

  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
