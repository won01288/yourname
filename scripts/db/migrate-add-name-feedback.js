// 프리미엄 작명 미리보기 "이름 삭제" 피드백(CLAUDE.md 0.9) — name_feedback·hanja_admin_forbidden
// 테이블 추가. 전부 멱등. 새 코드가 두 테이블을 참조하므로 배포 전에 실행해야 한다.
// 실행: node scripts/db/migrate-add-name-feedback.js
const { createClient } = require("@libsql/client");
const { loadEnv } = require("./env");

loadEnv();

async function main() {
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  await client.execute(`CREATE TABLE IF NOT EXISTS name_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    preview_id INTEGER,
    hangul TEXT NOT NULL,
    gender TEXT,
    surname_hanja TEXT,
    hanja_chars TEXT NOT NULL,
    hanja_detail TEXT NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('meaning', 'dislike')),
    resolved_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await client.execute("CREATE INDEX IF NOT EXISTS idx_name_feedback_user_id ON name_feedback(user_id)");
  await client.execute("CREATE INDEX IF NOT EXISTS idx_name_feedback_reason ON name_feedback(reason, resolved_at)");
  console.log("name_feedback 테이블을 확인했습니다.");

  await client.execute(`CREATE TABLE IF NOT EXISTS hanja_admin_forbidden (
    char TEXT PRIMARY KEY,
    reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  console.log("hanja_admin_forbidden 테이블을 확인했습니다.");

  client.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
