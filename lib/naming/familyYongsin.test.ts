import { describe, it, expect } from "vitest";
import { aggregateElements } from "./elements";
import { judgeStrength, deriveYongsin } from "./yongsin";
import { deriveFamilyYongsin, analyzeParentChildRelation } from "./familyYongsin";
import type { Saju } from "./types";

// yongsin.test.ts와 동일한 실제 사주(1990-05-15 14:30 양력). 일간 庚(金), 신강.
const STRONG_SAJU: Saju = {
  year: { stem: "庚", branch: "午" },
  month: { stem: "辛", branch: "巳" },
  day: { stem: "庚", branch: "辰" },
  hour: { stem: "癸", branch: "未" },
};

// yongsin.test.ts와 동일한 실제 사주(2000-06-15 12:00 양력). 일간 甲(木), 신약(개인 기준 지지율 35%).
const WEAK_SAJU: Saju = {
  year: { stem: "庚", branch: "辰" },
  month: { stem: "壬", branch: "午" },
  day: { stem: "甲", branch: "辰" },
  hour: { stem: "庚", branch: "午" },
};

// 합성 검증 전용 합성 사주(4주 전부 甲子) — 木 4 + 水 4로만 구성돼(합 8) 가중합성 계산을
// 손으로 검산하기 쉽다. 실제 날짜에 대응하지 않는 순수 테스트 데이터다.
const ALL_WOOD_WATER_SAJU: Saju = {
  year: { stem: "甲", branch: "子" },
  month: { stem: "甲", branch: "子" },
  day: { stem: "甲", branch: "子" },
  hour: { stem: "甲", branch: "子" },
};

// analyzeParentChildRelation 검증 전용 — 일간이 火(丙)인 순수 테스트 사주.
const FIRE_DAY_SAJU: Saju = {
  year: { stem: "丙", branch: "午" },
  month: { stem: "丙", branch: "午" },
  day: { stem: "丙", branch: "午" },
  hour: { stem: "丙", branch: "午" },
};

describe("deriveFamilyYongsin — combineDistributions", () => {
  it("가족 합성 오행분포의 합은 항상 8이다(개인 분포의 가중평균은 합을 보존한다)", () => {
    const result = deriveFamilyYongsin(STRONG_SAJU, WEAK_SAJU, STRONG_SAJU);
    const total =
      result.familyDistribution.木 +
      result.familyDistribution.火 +
      result.familyDistribution.土 +
      result.familyDistribution.金 +
      result.familyDistribution.水;
    expect(total).toBeCloseTo(8, 10);
  });

  it("세 사람이 모두 같은 사주면 가족 합성 분포는 개인 분포와 정확히 같다", () => {
    const result = deriveFamilyYongsin(STRONG_SAJU, STRONG_SAJU, STRONG_SAJU);
    expect(result.familyDistribution).toEqual(aggregateElements(STRONG_SAJU));
    expect(result.strength).toBe("신강");
    // 일간 金 → 식상(水), 관성(火) — yongsin.test.ts의 개인 판정 결과와 동일해야 한다.
    expect(result.yongsin).toEqual(["水", "火"]);
  });

  it("자녀 2 : 아빠 1 : 엄마 1 가중치로 합성한다(FAMILY_YONGSIN_WEIGHTS)", () => {
    const result = deriveFamilyYongsin(WEAK_SAJU, ALL_WOOD_WATER_SAJU, ALL_WOOD_WATER_SAJU);
    // 손 검산: child.木=1.6·水=1.2, father=mother 木=4·水=4 → family.木=(1.6*2+4+4)/4=2.8, family.水=(1.2*2+4+4)/4=2.6
    expect(result.familyDistribution.木).toBeCloseTo(2.8, 10);
    expect(result.familyDistribution.水).toBeCloseTo(2.6, 10);
    expect(result.familyDistribution.火).toBeCloseTo(0.7, 10);
    expect(result.familyDistribution.土).toBeCloseTo(0.9, 10);
    expect(result.familyDistribution.金).toBeCloseTo(1.0, 10);
  });
});

describe("deriveFamilyYongsin — 자녀 단독 판정과 다르게 나올 수 있다", () => {
  it("자녀 혼자면 신약이지만, 木·水로만 구성된 부모와 합성하면 가족 기준으로는 신강이 된다", () => {
    // 베이스라인: 자녀 개인 판정은 신약(비겁+인성 35% < 50%).
    expect(judgeStrength(WEAK_SAJU, aggregateElements(WEAK_SAJU))).toBe("신약");

    // 부모가 둘 다 자녀의 비겁(木)·인성(水)에 해당하는 오행으로만 구성돼 있어, 가족 합성
    // 분포에서는 지지 비율이 67.5%까지 오른다 — 자녀 일간(木) 기준은 유지하되(분류 기준 고정),
    // "무엇이 부족한가"는 가족 전체 자원으로 바뀐다는 설계를 실제로 검증한다.
    const result = deriveFamilyYongsin(WEAK_SAJU, ALL_WOOD_WATER_SAJU, ALL_WOOD_WATER_SAJU);
    expect(result.strength).toBe("신강");
    // 신강 + 일간 木 → 식상(火), 관성(金).
    expect(result.yongsin).toEqual(["火", "金"]);
  });
});

describe("analyzeParentChildRelation", () => {
  it("부모 일간이 자녀 일간을 생하면 상생으로 분류한다", () => {
    // 부모 일간 木(ALL_WOOD_WATER_SAJU, 甲) → 자녀 일간 火(FIRE_DAY_SAJU, 丙): 木生火.
    const relation = analyzeParentChildRelation(
      "아빠",
      ALL_WOOD_WATER_SAJU,
      deriveYongsin(ALL_WOOD_WATER_SAJU, aggregateElements(ALL_WOOD_WATER_SAJU)),
      FIRE_DAY_SAJU,
      deriveYongsin(FIRE_DAY_SAJU, aggregateElements(FIRE_DAY_SAJU))
    );
    expect(relation.parentDayMasterElement).toBe("木");
    expect(relation.childDayMasterElement).toBe("火");
    expect(relation.dayMasterRelation).toBe("상생");
  });

  it("자녀 일간이 부모 일간을 생하면 역상생으로 분류한다", () => {
    // 부모 일간 火(FIRE_DAY_SAJU) → 자녀 일간 木(ALL_WOOD_WATER_SAJU): 자녀(木)가 부모(火)를 생함.
    const relation = analyzeParentChildRelation(
      "엄마",
      FIRE_DAY_SAJU,
      deriveYongsin(FIRE_DAY_SAJU, aggregateElements(FIRE_DAY_SAJU)),
      ALL_WOOD_WATER_SAJU,
      deriveYongsin(ALL_WOOD_WATER_SAJU, aggregateElements(ALL_WOOD_WATER_SAJU))
    );
    expect(relation.dayMasterRelation).toBe("역상생");
  });

  it("부모와 자녀의 일간이 같은 오행이면 비화로 분류한다", () => {
    const relation = analyzeParentChildRelation(
      "아빠",
      STRONG_SAJU,
      deriveYongsin(STRONG_SAJU, aggregateElements(STRONG_SAJU)),
      STRONG_SAJU,
      deriveYongsin(STRONG_SAJU, aggregateElements(STRONG_SAJU))
    );
    expect(relation.dayMasterRelation).toBe("비화");
  });

  it("부모 일간과 자녀 일간이 상극 관계면 상극으로 분류한다", () => {
    // 부모 일간 木(ALL_WOOD_WATER_SAJU) → 자녀 일간 金(STRONG_SAJU, 庚): 金克木.
    const relation = analyzeParentChildRelation(
      "엄마",
      ALL_WOOD_WATER_SAJU,
      deriveYongsin(ALL_WOOD_WATER_SAJU, aggregateElements(ALL_WOOD_WATER_SAJU)),
      STRONG_SAJU,
      deriveYongsin(STRONG_SAJU, aggregateElements(STRONG_SAJU))
    );
    expect(relation.dayMasterRelation).toBe("상극");
  });

  it("부모와 자녀의 개인 용신이 겹치는 오행만 sharedYongsinElements로 반환한다", () => {
    // WEAK_SAJU(자녀) 개인 용신 [水,木] / STRONG_SAJU(부모) 개인 용신 [水,火] — 교집합은 水뿐.
    const relation = analyzeParentChildRelation(
      "아빠",
      STRONG_SAJU,
      deriveYongsin(STRONG_SAJU, aggregateElements(STRONG_SAJU)),
      WEAK_SAJU,
      deriveYongsin(WEAK_SAJU, aggregateElements(WEAK_SAJU))
    );
    expect(relation.sharedYongsinElements).toEqual(["水"]);
  });
});

describe("deriveFamilyYongsin — reason", () => {
  it("가중치(50%/25%/25%)와 가족 합성이라는 사실을 명시적으로 서술한다", () => {
    const result = deriveFamilyYongsin(STRONG_SAJU, WEAK_SAJU, STRONG_SAJU);
    expect(result.reason).toContain("자녀 50%");
    expect(result.reason).toContain("아빠 25%");
    expect(result.reason).toContain("엄마 25%");
    expect(result.reason).toContain("가족");
    expect(result.reason).toContain(result.strength);
  });
});
