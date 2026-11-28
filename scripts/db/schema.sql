-- CLAUDE.md 4장 데이터 모델. Turso(libSQL)에 적용하는 스키마.

CREATE TABLE IF NOT EXISTS hanja (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  char TEXT NOT NULL UNIQUE,
  readings TEXT NOT NULL,            -- JSON 배열, 예: ["가"]
  stroke_original INTEGER,           -- 원획 (CLAUDE.md 3.2)
  stroke_actual INTEGER,             -- 필획
  radical TEXT,                      -- 부수 (강희자전 214부수 대표자)
  element TEXT,                      -- 자원오행 (木/火/土/金/水), 미배정 시 NULL
  meaning TEXT,                      -- 뜻풀이 (현재는 Unihan 영문 뜻풀이)
  is_name_allowed INTEGER NOT NULL DEFAULT 1,  -- 인명용 한자 여부
  is_forbidden INTEGER NOT NULL DEFAULT 0,     -- 불용문자 여부
  forbidden_reason TEXT,             -- 불용 사유 (nullable)
  verification_status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (verification_status IN ('confirmed', 'unverified')),
    -- confirmed: OCR 결과가 Unihan 공인 한국어 독음과 일치해 교차검증됨
    -- unverified: OCR 신뢰도는 높으나 독립 교차검증은 안 됨 (추후 보강 대상)
  is_common INTEGER NOT NULL DEFAULT 0,
    -- 교육용 기초한자(Unihan kKoreanEducationHanja, 대한민국 교육부 공식 1,800자) 포함 여부.
    -- CLAUDE.md 3.6 — 후보 생성 시 "생소한 한자" 억제용 가산점으로만 쓴다. 기존 테이블에는
    -- migrate-add-is-common.js로 추가했다(이 CREATE TABLE은 신규 설치 기준).
  hun TEXT
    -- 한글 훈(訓) 한 단어(예: "하늘"). 한국어 위키낱말사전 "부록:한문 교육용 기초 한자 1800"
    -- (CC BY-SA 4.0)에서 가져온 값 — LLM 번역이 아니라 공개 라이선스 데이터 재사용
    -- (CLAUDE.md 3.10). 이 표 밖 한자는 NULL. 기존 테이블에는 migrate-add-hun.js +
    -- seed-hanja-hun.js로 추가했다(이 CREATE TABLE은 신규 설치 기준).
);

CREATE INDEX IF NOT EXISTS idx_hanja_char ON hanja(char);

CREATE TABLE IF NOT EXISTS surname (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hangul TEXT NOT NULL,
  hanja TEXT NOT NULL,
  stroke_original INTEGER NOT NULL,
  initial_element TEXT NOT NULL,     -- 초성 발음오행
  UNIQUE(hangul, hanja)
);

CREATE TABLE IF NOT EXISTS numerology_81 (
  number INTEGER PRIMARY KEY,        -- 1~81
  fortune TEXT NOT NULL,             -- 길/흉/반길 등
  title TEXT,                        -- 수리 명칭
  description TEXT                   -- 해설
);

-- CLAUDE.md 3.6 확장(2026.7.26) — 후보 생성의 이름 후보 풀. 자유 조합이 아니라 이 표에 있는
-- 한글 이름만 후보로 나올 수 있다. GIVEN_NAME_LENGTH=2 제약에 맞춰 2글자만 적재한다.
-- 2026.8.2 재구성 — 기존 korean_name.xlsx 상위 300개(남녀 각) + namechart.kr 2020~2026 기반
-- 신규 풀을 합쳤다(재현: etc/build_final_given_names.py). is_featured는 그 재구성 시 "추천 시
-- 약간의 가중치를 줄 이름"(기존 상위 300개 전부 + 신규 풀 상위 500개)을 표시한다
-- (lib/naming/candidates.ts CANDIDATE_SCORE_WEIGHTS.featured 참고).
CREATE TABLE IF NOT EXISTS given_name (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hangul TEXT NOT NULL,              -- 한글 이름 2글자, 예: "서준"
  gender TEXT NOT NULL CHECK (gender IN ('M', 'F')),
  frequency INTEGER NOT NULL,        -- 원본 표의 실사용 빈도(순위 아님, 클수록 많이 쓰임)
  is_featured INTEGER NOT NULL DEFAULT 0, -- 추천 시 약간의 가중치를 줄 이름인지(0/1)
  UNIQUE(hangul, gender)
);

CREATE INDEX IF NOT EXISTS idx_given_name_gender ON given_name(gender);

-- 로그인(이메일/비밀번호) 베타. 목적은 결과 재조회뿐이라 최소 스키마만 둔다.
-- 비밀번호는 Node 내장 crypto(scrypt)로 해시(신규 의존성 없음), 세션은 JWT가 아니라
-- DB-backed opaque 토큰(쿠키엔 원본, DB엔 SHA-256 해시만 저장 — 유출 시 재사용 불가).
-- 기존 4테이블처럼 FK 제약은 쓰지 않고, 소유권은 매 쿼리의 WHERE user_id = ?로 강제한다.
CREATE TABLE IF NOT EXISTS user (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,        -- 저장 전 소문자/trim 정규화(애플리케이션 레벨). 소셜 로그인이 이메일을
                                      -- 제공하지 않으면(카카오 이메일 미동의 등) 합성 placeholder를 저장한다.
  password_hash TEXT NOT NULL,       -- "scrypt:v1:<saltHex>:<hashHex>" (버전 접두어로 향후 파라미터 변경 대비).
                                      -- 소셜 로그인 전용 계정은 "oauth:v1:<provider>" 형식의 sentinel을 저장한다
                                      -- (verifyPassword가 parts[0]!=="scrypt"에서 바로 false를 반환해 로그인 불가 —
                                      -- password_hash NOT NULL 제약을 유지하면서 별도 마이그레이션 없이 처리).
  display_name TEXT,                 -- 소셜 로그인 닉네임(nullable). 이메일/비밀번호 가입자는 NULL로 남는다.
  phone TEXT,                        -- 소셜 로그인 시 제공자가 내려준 휴대전화번호(nullable). 네이버 response.mobile /
                                      -- 카카오 kakao_account.phone_number 원문 그대로 저장, 가공하지 않는다.
  real_name TEXT,                    -- 네이버가 제공하는 "회원이름"(실명, nullable). 카카오는 실명 제공 항목이 없어
                                      -- 항상 NULL. display_name(닉네임)과는 별개 값.
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,               -- 원본 토큰이 아니라 SHA-256(hex)
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL           -- 생성 시 datetime('now','+30 days')로 고정(슬라이딩 갱신 없음)
);

CREATE INDEX IF NOT EXISTS idx_session_user_id ON session(user_id);

-- SNS 로그인(카카오/네이버) — 어떤 소셜 계정이 어떤 회원(user.id)과 연결되는지 저장한다.
-- next-auth(Auth.js)는 OAuth 처리 전용으로만 쓰고, 세션 자체는 여전히 session 테이블(위)의
-- DB-backed opaque 토큰이 담당하지 않는다는 점에 유의 — OAuth 로그인은 next-auth의 JWT 세션을
-- 그대로 쓰되, 그 JWT 안에 이 테이블로 찾은 user.id를 실어 getCurrentUser()가 두 로그인 방식을
-- 하나의 AuthUser로 합쳐 반환한다(lib/auth.ts). provider_account_id는 각 제공자가 발급하는
-- 고유하고 불변인 회원 식별자(카카오 id, 네이버 response.id) — 이메일이 아니라 이 값을
-- 기준으로 매칭해야, 이메일 제공 여부와 무관하게(카카오는 이메일 동의가 별도 심사 대상) 항상
-- 동일 계정으로 재로그인된다. 이메일이 일치하는 기존 계정이 있으면 자동으로 연결한다(findOrCreateOAuthUser).
CREATE TABLE IF NOT EXISTS oauth_account (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('kakao', 'naver')),
  provider_account_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(provider, provider_account_id)
);

CREATE INDEX IF NOT EXISTS idx_oauth_account_user_id ON oauth_account(user_id);

-- 무료 "이름 점수 확인" 결과. 영구 보관, 사용자가 원하면 개별 삭제 가능(하드 삭제).
CREATE TABLE IF NOT EXISTS score_result (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  request_payload TEXT NOT NULL,     -- ScoreRequestPayload JSON 원본
  result TEXT NOT NULL,              -- ScoreApiResult JSON 원본 (ScoreDashboard가 그대로 재소비)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_score_result_user_id ON score_result(user_id);

-- 프리미엄 "작명" 결과. 생성 후 30일간만 재조회 가능(별도 삭제 기능 없음, 조회 시점 expires_at 필터).
-- result에 LLM report까지 포함해 verbatim 저장 — 재열람 시 LLM을 다시 호출하지 않기 위함(비용 방지).
CREATE TABLE IF NOT EXISTS naming_result (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  request_payload TEXT NOT NULL,     -- NameRequestPayload JSON 원본
  result TEXT NOT NULL,              -- NameApiResult JSON 원본 (LLM report 포함)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,          -- INSERT 시 datetime('now','+30 days')로 계산
  parent_naming_result_id INTEGER    -- "같은 사주로 더 추천받기" 세션의 루트 naming_result.id.
                                      -- NULL이면 이 행 자체가 루트. 항상 루트를 가리키는 star
                                      -- topology(체인 아님) — 서버가 매 요청마다 재계산해 강제한다.
);

CREATE INDEX IF NOT EXISTS idx_naming_result_user_id ON naming_result(user_id);
CREATE INDEX IF NOT EXISTS idx_naming_result_parent ON naming_result(parent_naming_result_id);

-- 결제(페이앱, CLAUDE.md 0.4) — 프리미엄 작명 유료화 1단계. candidate_count(3/5/10) 티어별
-- 가격을 관리자가 바꿀 수 있도록 코드 상수가 아니라 DB에 둔다.
CREATE TABLE IF NOT EXISTS price_tier (
  candidate_count INTEGER PRIMARY KEY CHECK (candidate_count IN (3, 5, 10)),
  price INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 결제 주문 1건 = "candidate_count개 생성 1회 이용권". status는 pending(생성 직후)
-- -> paid(페이앱 feedbackurl 웹훅으로만 전이 — 유일한 신뢰 소스) -> consumed(app/api/name이
-- 원자적 UPDATE로 claim, 이중사용 방지) 순으로 진행하거나, paid 이전에 canceled/failed로 끝난다.
-- FK 제약은 기존 관례와 동일하게 쓰지 않고, 소유권은 매 조회 WHERE user_id = ?로 강제한다.
CREATE TABLE IF NOT EXISTS payment_order (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  candidate_count INTEGER NOT NULL,
  amount INTEGER NOT NULL,           -- 실제 결제(청구)한 금액. 할인코드가 적용되면 할인 후 금액(2026.8.7).
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'consumed', 'canceled', 'failed')),
  provider TEXT NOT NULL DEFAULT 'payapp',
  provider_order_id TEXT,            -- 페이앱 mul_no 등 PG사 측 주문번호(웹훅 수신 후 채워짐)
  pay_type TEXT,                     -- 실제 사용된 결제수단(card/applepay/payco/vbank/phone 등,
                                      -- 웹훅 pay_type+paymethod_group을 정규화). 관리자 가시성 전용,
                                      -- 결제/주문 상태 판정에는 쓰이지 않는다(2026.8.7).
  pending_payload TEXT,              -- 결제 시작 시점의 NameRequestPayload(JSON) 스냅샷. 모바일
                                      -- 풀리다이렉트(카카오페이 등 앱 전환)로 복귀할 때 브라우저
                                      -- 탭/컨텍스트가 바뀌어 sessionStorage가 유실될 수 있어, 서버가
                                      -- 진짜 소스로 들고 있다가 orderId만으로 복원할 수 있게 한다.
  discount_code TEXT,                -- 적용된 할인코드(대문자 정규화), 없으면 NULL (2026.8.7, 할인코드).
  discount_percent INTEGER,          -- 적용 당시 할인율 스냅샷(코드가 나중에 바뀌어도 이 주문엔 영향 없음).
  original_amount INTEGER,           -- 할인 전 price_tier 가격 스냅샷. 화면에 취소선 원가를 보여주는 용도.
  naming_result_id INTEGER,          -- 이 주문으로 생성된 naming_result.id (소비 후 best-effort 연결)
  -- CLAUDE.md 0.7(가족 조화 작명, 신규) — 이 테이블은 naming/family_naming 두 상품이 공유한다.
  -- 페이앱 웹훅이 var1(=payment_order.id) 정수 하나만으로 주문을 식별해, 완전히 별도 테이블을
  -- 두면 AUTOINCREMENT id가 충돌하기 때문이다. product_type이 상품을 구분하고, 결과 연결 컬럼은
  -- 상품별로 분리한다(naming_result_id/family_naming_result_id).
  product_type TEXT NOT NULL DEFAULT 'naming' CHECK (product_type IN ('naming', 'family_naming')),
  family_naming_result_id INTEGER,   -- 이 주문으로 생성된 family_naming_result.id
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_order_user_id ON payment_order(user_id);

-- 가족 조화 작명 전용 가격 테이블(CLAUDE.md 0.7). price_tier(프리미엄 작명)와 완전히 별개다 —
-- "별도 유료 상품"으로 설계했기 때문에 가격 스케일이 다를 수 있다.
CREATE TABLE IF NOT EXISTS family_price_tier (
  candidate_count INTEGER PRIMARY KEY CHECK (candidate_count IN (3, 5, 10)),
  price INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 가족 조화 작명 결과(CLAUDE.md 0.7). naming_result와 동일한 패턴 — result에 LLM report까지 포함해
-- verbatim 저장하고, 30일간만 재조회 가능(조회 시점 expires_at 필터). "같은 사주로 더 추천받기"
-- (Phase 22, 2026.8.17)를 프리미엄 작명(0.6)과 동일한 star topology로 지원한다.
CREATE TABLE IF NOT EXISTS family_naming_result (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  request_payload TEXT NOT NULL,     -- FamilyNameRequestBody JSON 원본
  result TEXT NOT NULL,              -- FamilyNameApiResult JSON 원본 (LLM report 포함)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,          -- INSERT 시 datetime('now','+30 days')로 계산
  parent_family_naming_result_id INTEGER -- "같은 사주로 더 추천받기" 세션의 루트 family_naming_result.id.
                                      -- NULL이면 이 행 자체가 루트. naming_result.parent_naming_result_id와
                                      -- 동일한 star topology(체인 아님) — 서버가 매 요청마다 재계산해 강제한다.
);

CREATE INDEX IF NOT EXISTS idx_family_naming_result_user_id ON family_naming_result(user_id);
CREATE INDEX IF NOT EXISTS idx_family_naming_result_parent ON family_naming_result(parent_family_naming_result_id);

-- 할인코드(CLAUDE.md 0.4 연장, 2026.8.7) — 마케팅 채널로 배포하는 코드(예: "XXLX2026")를 결제
-- 모달에서 입력하면 candidate_count 가격에 할인율을 적용한다. 사용 횟수 제한은 두지 않는다 —
-- 유효기간 내에는 누구나 반복 사용할 수 있는 일반적인 프로모션 코드로 설계했고, 관리자가
-- is_active를 0으로 내리면 유효기간이 남아 있어도 즉시 막을 수 있다.
CREATE TABLE IF NOT EXISTS discount_code (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,         -- 대문자로 정규화해 저장(대소문자 구분 없이 매칭).
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
  valid_from TEXT,                   -- NULL이면 즉시 유효. "YYYY-MM-DD HH:MM:SS"(UTC, CURRENT_TIMESTAMP와 동일 형식).
  valid_until TEXT NOT NULL,         -- 위와 동일 형식. 이 시각 이후로는 만료.
  is_active INTEGER NOT NULL DEFAULT 1, -- 관리자가 유효기간과 무관하게 즉시 껐다 켤 수 있는 스위치.
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 회원 문의하기(CLAUDE.md 0.5) — 로그인한 회원 전용, 다른 회원에게 공개되지 않는다(소유권은
-- 매 조회 WHERE user_id = ?로 강제, 기존 관례와 동일). answer/answered_at이 둘 다 NULL이면
-- "답변대기", 채워지면 "답변완료"다 — 별도 status 컬럼을 두지 않고 이 두 값으로 상태를 판별한다.
-- 텍스트 문의/답변만 지원하고, 영구 보관하되 관리자가 원하면 하드 삭제할 수 있다.
CREATE TABLE IF NOT EXISTS inquiry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  content TEXT NOT NULL,
  answer TEXT,
  answered_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inquiry_user_id ON inquiry(user_id);

-- 프리미엄 작명 미리보기 세션(CLAUDE.md 0.8, Phase 23). 무료로 보여준 후보(Candidate[])를 그대로
-- 저장해, 레포트 단계에서 재생성하지 않고 이 저장본에서 선택한 이름만 골라 쓴다(후보 생성이
-- 무작위 선택을 포함하므로 재생성하면 다른 이름이 나올 수 있다, 3.6.5).
CREATE TABLE IF NOT EXISTS naming_preview (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  request_payload TEXT NOT NULL,       -- 생년월일시·성씨·성별 JSON. 레포트 단계는 이 값으로 사주를 재계산한다.
  candidates TEXT NOT NULL,            -- 지금까지 보여준 Candidate[] JSON (더보기마다 이어붙임)
  reported_hangul TEXT NOT NULL DEFAULT '[]', -- 이미 레포트를 받은 이름(hangul) JSON 배열
  has_more INTEGER NOT NULL DEFAULT 1, -- 더보기로 더 받을 수 있는 이름이 남았는지(마지막 생성 시점 기준)
  root_naming_result_id INTEGER,       -- 이 미리보기 세션의 naming_result 루트 id (첫 레포트 또는 과거 세션 루트)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL             -- INSERT 시 datetime('now','+30 days')
);

CREATE INDEX IF NOT EXISTS idx_naming_preview_user_id ON naming_preview(user_id);

-- 프리미엄 작명 이름 1개당 정액(CLAUDE.md 0.8). price_tier의 CHECK(3,5,10) 제약 때문에 별도
-- 단일 행 테이블로 둔다. 관리자가 /admin/pricing에서 수정한다.
CREATE TABLE IF NOT EXISTS naming_unit_price (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  price INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO naming_unit_price (id, price) VALUES (1, 1300);

-- 프리미엄 작명 미리보기 "이름 삭제" 피드백(CLAUDE.md 0.9). 두 사유 모두 그 이름을 해당 사용자에게
-- 다시 추천하지 않는 근거이고, reason='meaning'은 관리자 화면(/admin/name-feedback)에서 모아 본다.
CREATE TABLE IF NOT EXISTS name_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  preview_id INTEGER,
  hangul TEXT NOT NULL,
  gender TEXT,
  surname_hanja TEXT,
  hanja_chars TEXT NOT NULL,           -- 이름 한자 2자를 이어붙인 문자열(예: "峒和")
  hanja_detail TEXT NOT NULL,          -- [{char, hun, reading}] JSON
  reason TEXT NOT NULL CHECK (reason IN ('meaning', 'dislike')),
  resolved_at TEXT,                    -- 관리자 처리 시각(meaning 전용)
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_name_feedback_user_id ON name_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_name_feedback_reason ON name_feedback(reason, resolved_at);

-- 관리자가 사용자 신고로 불용문자 확정한 한자. hanja.is_forbidden에 즉시 반영하고, seed-hanja.js가
-- hanja를 다시 적재할 때 이 표를 재적용해 결정이 덮어써지지 않게 한다.
CREATE TABLE IF NOT EXISTS hanja_admin_forbidden (
  char TEXT PRIMARY KEY,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
