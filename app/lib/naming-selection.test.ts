import { describe, expect, it } from "vitest";
import { parseSelectionPayload, validateSelection } from "./naming-selection";
import { computeNamingPrice, isAdminFreeNamingSelection, NAMING_SELECTION_MAX } from "../../lib/payment/config";

const AVAILABLE = ["서준", "도윤", "하준", "민준", "지호", "예준", "시우", "주원", "은우", "선우", "유준", "건우"];

describe("validateSelection", () => {
  it("정상 선택은 통과한다", () => {
    expect(validateSelection(["서준", "도윤"], AVAILABLE, [])).toEqual({ ok: true, selected: ["서준", "도윤"] });
  });

  it("0개는 거부한다", () => {
    expect(validateSelection([], AVAILABLE, []).ok).toBe(false);
  });

  it(`최대 ${NAMING_SELECTION_MAX}개까지 허용하고 초과는 거부한다`, () => {
    expect(validateSelection(AVAILABLE.slice(0, NAMING_SELECTION_MAX), AVAILABLE, []).ok).toBe(true);
    expect(validateSelection(AVAILABLE.slice(0, NAMING_SELECTION_MAX + 1), AVAILABLE, []).ok).toBe(false);
  });

  it("중복 선택은 거부한다", () => {
    expect(validateSelection(["서준", "서준"], AVAILABLE, []).ok).toBe(false);
  });

  it("미리보기에 없는 이름은 거부한다", () => {
    expect(validateSelection(["서준", "가나"], AVAILABLE, []).ok).toBe(false);
  });

  it("이미 레포트를 받은 이름은 거부한다", () => {
    expect(validateSelection(["서준", "도윤"], AVAILABLE, ["도윤"]).ok).toBe(false);
  });
});

describe("parseSelectionPayload", () => {
  it("정상 payload를 파싱한다", () => {
    expect(parseSelectionPayload({ previewId: 3, selectedHangul: ["서준"] })).toEqual({
      previewId: 3,
      selectedHangul: ["서준"],
    });
  });

  it("형식이 틀리면 null", () => {
    expect(parseSelectionPayload(null)).toBeNull();
    expect(parseSelectionPayload({ previewId: "3", selectedHangul: [] })).toBeNull();
    expect(parseSelectionPayload({ previewId: 1.5, selectedHangul: [] })).toBeNull();
    expect(parseSelectionPayload({ previewId: 3, selectedHangul: [1] })).toBeNull();
    expect(parseSelectionPayload({ previewId: 3 })).toBeNull();
  });
});

describe("이름당 정액 가격", () => {
  it("선택 개수 × 단가", () => {
    expect(computeNamingPrice(1, 1300)).toBe(1300);
    expect(computeNamingPrice(7, 1300)).toBe(9100);
  });

  it("관리자 무료 테스트는 관리자 + 1~3개일 때만", () => {
    expect(isAdminFreeNamingSelection(true, 1)).toBe(true);
    expect(isAdminFreeNamingSelection(true, 3)).toBe(true);
    expect(isAdminFreeNamingSelection(true, 4)).toBe(false);
    expect(isAdminFreeNamingSelection(true, 0)).toBe(false);
    expect(isAdminFreeNamingSelection(false, 2)).toBe(false);
  });
});
