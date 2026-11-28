// 서비스 기능 플래그. 코드는 지우지 않고 노출만 끄고 켜기 위한 스위치를 한 곳에 모은다.

/**
 * 가족 조화 작명(/family-naming) 노출 여부 — 2026.11.28 숨김 처리(사용자 결정).
 * false면 랜딩·마이페이지·관리자 화면의 진입점이 사라지고, 관련 페이지·API는 404를 반환한다.
 * 다시 열 때는 true로 바꾸고 docs/archive/family-naming.md의 "재오픈 체크리스트"를 따른다.
 */
export const FAMILY_NAMING_ENABLED = false;
