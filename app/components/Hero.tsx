import type { ReactNode } from "react";
import PageHero from "./PageHero";

interface HeroProps {
  /** 2026.8.17 — NamingWizardClient·FamilyNamingWizardClient가 같은 <Hero/>를 쓰면서도 위저드
   * 상단 문구가 완전히 동일해 "지금 어느 서비스에 들어와 있는지" 구분이 안 된다는 피드백이 있었다.
   * 세 값 모두 옵셔널로 두고 기본값은 기존 프리미엄 작명(자녀 1인) 문구를 유지해, `<Hero />`를
   * 그대로 쓰던 app/naming/NamingWizardClient.tsx는 무수정으로 동작한다 — 가족 조화 작명 쪽에서만
   * 세 값을 오버라이드한다. */
  /** PageHero의 eyebrow prop과 동일하게 string 고정(짧은 라벨 문구라 서식이 필요 없다). */
  eyebrow?: string;
  title?: ReactNode;
  description?: ReactNode;
}

// design.md 2장 — 키네틱 타이포그래피는 랜딩 히어로 진입 애니메이션에만 절제해서 사용한다.
// design.md 3.6 — 배경 앰비언트/모티프는 이 히어로 영역에만 적용한다.
export default function Hero({ eyebrow, title, description }: HeroProps = {}) {
  return (
    <PageHero
      eyebrow={eyebrow ?? "정통 기반 현대식 작명 서비스"}
      title={
        title ?? (
          <>
            사주를 깊이 읽고,
            <br className="hidden sm:inline" />
            {" "}가장 좋은 이름을 찾습니다
          </>
        )
      }
      description={
        description ?? (
          <>
            생년월일시를 입력하면 사주를 분석해 용신을 도출하고,
            <br className="hidden sm:inline" />
            {" "}발음오행·수리·자원오행을 따져 근거가 분명한 작명 레포트를 제공합니다.
          </>
        )
      }
    />
  );
}
