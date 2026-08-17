"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Hero from "@/app/components/Hero";
import FamilyInputForm, { FAMILY_WIZARD_LAST_STEP } from "@/app/components/FamilyInputForm";
import LoadingStages from "@/app/components/LoadingStages";
import FamilyResultsDashboard from "@/app/components/FamilyResultsDashboard";
import AuthRequiredModal from "@/app/components/AuthRequiredModal";
import PaymentRequiredModal from "@/app/components/PaymentRequiredModal";
import { submitFamilyNaming, type FamilyNameApiResult, type FamilyNameRequestPayload } from "@/app/lib/family-name-client";
import type { CandidateCount } from "@/lib/naming/config";

// CLAUDE.md 0.7 — NamingWizardClient.tsx(프리미엄 작명)와 같은 상태 머신(form→loading→result,
// 로그인/결제 모달, 모바일 풀리다이렉트 복귀, bfcache 재확인 폴링)을 그대로 이식한다. 다만 v1은
// "같은 사주로 더 추천받기"(moreMode) 개념이 없어 그 분기는 가져오지 않는다 — 결제 실패 시
// 원인 폭을 좁히는 만큼, 프리미엄 작명에서 실전 검증된 이 인프라를 재구현하지 않고 그대로
// 재사용하는 것이 결제 신뢰성 측면에서 가장 안전하다.

type Stage = "form" | "loading" | "result";

const PENDING_FAMILY_NAMING_KEY = "yourname_pending_family_naming";
const PENDING_FAMILY_PAYMENT_KEY = "yourname_pending_family_payment";

const IN_PROGRESS_POLL_INTERVAL_MS = 3000;
const IN_PROGRESS_POLL_TIMEOUT_MS = 5 * 60 * 1000;

const FAMILY_LOADING_STAGES = [
  "자녀·아빠·엄마 사주를 계산하는 중",
  "가족 공통 용신을 도출하는 중",
  "가족 조화에 맞는 이름 후보를 찾는 중",
  "가족 이야기와 이름 해설을 쓰는 중",
];

interface InProgressOrder {
  orderId: number;
  candidateCount: CandidateCount;
}

interface FamilyNamingWizardClientProps {
  isLoggedIn: boolean;
  isAdmin: boolean;
  inProgressOrder: InProgressOrder | null;
}

export default function FamilyNamingWizardClient({ isLoggedIn, isAdmin, inProgressOrder }: FamilyNamingWizardClientProps) {
  const [stage, setStage] = useState<Stage>(inProgressOrder ? "loading" : "form");
  const [activeInProgressOrder, setActiveInProgressOrder] = useState<InProgressOrder | null>(inProgressOrder);
  const [submitting, setSubmitting] = useState(false);
  const [requestDone, setRequestDone] = useState(false);
  const [lastPayload, setLastPayload] = useState<FamilyNameRequestPayload | null>(null);
  const [resumeToLastStep, setResumeToLastStep] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("resume") !== "1") return;
    const raw = sessionStorage.getItem(PENDING_FAMILY_NAMING_KEY);
    sessionStorage.removeItem(PENDING_FAMILY_NAMING_KEY);
    if (!raw) return;
    let payload: FamilyNameRequestPayload;
    try {
      payload = JSON.parse(raw) as FamilyNameRequestPayload;
    } catch {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLastPayload(payload);
    setResumeToLastStep(true);
  }, []);

  const [surnameOptions, setSurnameOptions] = useState<string[] | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<FamilyNameApiResult | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [paidOrder, setPaidOrder] = useState<{ id: number; candidateCount: CandidateCount } | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [priceByCount, setPriceByCount] = useState<Partial<Record<CandidateCount, number>>>({});
  const pendingResult = useRef<FamilyNameApiResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/payment/family-price-tiers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tiers?: { candidateCount: CandidateCount; price: number }[] } | null) => {
        if (cancelled || !data?.tiers) return;
        const map: Partial<Record<CandidateCount, number>> = {};
        for (const tier of data.tiers) map[tier.candidateCount] = tier.price;
        setPriceByCount(map);
      })
      .catch(() => {
        // 가격 표시만 실패할 뿐 결제 자체(family-checkout API)는 별도로 가격을 다시 조회하므로 무시한다.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const doSubmit = useCallback(async (payload: FamilyNameRequestPayload) => {
    setLastPayload(payload);
    setResumeToLastStep(false);
    setErrorMessage(null);
    setSubmitting(true);
    setRequestDone(false);
    setStage("loading");

    const outcome = await submitFamilyNaming(payload);
    setSubmitting(false);

    if (!outcome.ok) {
      setStage("form");
      if (outcome.authRequired) {
        sessionStorage.setItem(PENDING_FAMILY_NAMING_KEY, JSON.stringify(payload));
        setShowAuthModal(true);
        return;
      }
      if (outcome.paymentRequired) {
        setPaidOrder(null);
        sessionStorage.setItem(PENDING_FAMILY_PAYMENT_KEY, JSON.stringify(payload));
        setShowPaymentModal(true);
        return;
      }
      setErrorMessage(outcome.error);
      setSurnameOptions(outcome.surnameOptions ?? null);
      return;
    }

    setSurnameOptions(null);
    pendingResult.current = outcome.data;
    setRequestDone(true);
  }, []);

  const handleLoginRequired = useCallback((payload: FamilyNameRequestPayload) => {
    sessionStorage.setItem(PENDING_FAMILY_NAMING_KEY, JSON.stringify(payload));
    setLastPayload(payload);
    setShowAuthModal(true);
  }, []);

  const handlePaymentRequired = useCallback((payload: FamilyNameRequestPayload) => {
    sessionStorage.setItem(PENDING_FAMILY_PAYMENT_KEY, JSON.stringify(payload));
    setLastPayload(payload);
    setShowPaymentModal(true);
  }, []);

  const handlePaymentPaid = useCallback(
    (orderId: number) => {
      setShowPaymentModal(false);
      sessionStorage.removeItem(PENDING_FAMILY_PAYMENT_KEY);
      setLastPayload((current) => {
        if (!current) return current;
        setPaidOrder({ id: orderId, candidateCount: current.candidateCount });
        void doSubmit({ ...current, orderId });
        return current;
      });
    },
    [doSubmit]
  );

  // 모바일 풀리다이렉트 복귀(app/api/payment/family-checkout의 returnUrl이
  // /family-naming?paymentReturn=1&orderId=N 형태로 넘겨준다) — NamingWizardClient.tsx와 동일한
  // 이유로 서버 스냅샷(payment_order.pending_payload)을 진짜 소스로 쓴다.
  useEffect(() => {
    if (inProgressOrder) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("paymentReturn") !== "1") return;
    const orderId = Number(params.get("orderId"));
    if (!Number.isInteger(orderId)) return;

    const raw = sessionStorage.getItem(PENDING_FAMILY_PAYMENT_KEY);
    sessionStorage.removeItem(PENDING_FAMILY_PAYMENT_KEY);
    const fallbackPayload = ((): FamilyNameRequestPayload | null => {
      if (!raw) return null;
      try {
        return JSON.parse(raw) as FamilyNameRequestPayload;
      } catch {
        return null;
      }
    })();

    fetch(`/api/payment/orders/${orderId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { status?: string; payload?: FamilyNameRequestPayload | null } | null) => {
        const payload = data?.payload ?? fallbackPayload;
        if (!payload) return;

        setLastPayload(payload);
        setResumeToLastStep(true);

        if (data?.status === "paid") {
          setPaidOrder({ id: orderId, candidateCount: payload.candidateCount });
          void doSubmit({ ...payload, orderId });
        }
      })
      .catch(() => {
        if (!fallbackPayload) return;
        setLastPayload(fallbackPayload);
        setResumeToLastStep(true);
      });
  }, [doSubmit, inProgressOrder]);

  // bfcache 복원 등으로 서버 컴포넌트가 다시 실행되지 않는 경우를 위한 클라이언트 재확인
  // (NamingWizardClient.tsx와 동일한 이유) — ?productType=family_naming으로 상품을 구분한다.
  useEffect(() => {
    if (stage !== "form" || activeInProgressOrder) return;

    const checkInProgress = () => {
      if (document.visibilityState === "hidden") return;
      fetch("/api/payment/in-progress?productType=family_naming")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: InProgressOrder | null) => {
          if (!data) return;
          setShowPaymentModal(false);
          setActiveInProgressOrder(data);
          setStage("loading");
        })
        .catch(() => {
          // 네트워크 일시 오류 — 다음 pageshow/visibilitychange/focus에서 재시도
        });
    };

    checkInProgress();
    document.addEventListener("visibilitychange", checkInProgress);
    window.addEventListener("pageshow", checkInProgress);
    window.addEventListener("focus", checkInProgress);
    return () => {
      document.removeEventListener("visibilitychange", checkInProgress);
      window.removeEventListener("pageshow", checkInProgress);
      window.removeEventListener("focus", checkInProgress);
    };
  }, [stage, activeInProgressOrder]);

  useEffect(() => {
    if (!activeInProgressOrder) return;
    const { orderId, candidateCount } = activeInProgressOrder;

    let cancelled = false;
    const deadline = Date.now() + IN_PROGRESS_POLL_TIMEOUT_MS;

    const timer = setInterval(() => {
      if (cancelled) return;
      if (Date.now() > deadline) {
        clearInterval(timer);
        setStage("form");
        setErrorMessage("결과 생성이 예상보다 오래 걸리고 있어요. 마이페이지에서 완료 여부를 확인해 주세요.");
        return;
      }

      fetch(`/api/payment/orders/${orderId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              status?: string;
              familyNamingResultId?: number | null;
              payload?: FamilyNameRequestPayload | null;
            } | null
          ) => {
            if (cancelled || !data) return;

            if (data.familyNamingResultId) {
              clearInterval(timer);
              window.location.href = `/mypage/family-naming/${data.familyNamingResultId}`;
              return;
            }

            if (data.status !== "consumed") {
              clearInterval(timer);
              setStage("form");
              setErrorMessage("이전 생성 요청이 실패했습니다. 다시 시도해 주세요.");
              setActiveInProgressOrder(null);
              if (data.payload) {
                setLastPayload(data.payload);
                setResumeToLastStep(true);
                setPaidOrder({ id: orderId, candidateCount });
              }
            }
          }
        )
        .catch(() => {
          // 네트워크 일시 오류 — 다음 폴링에서 재시도
        });
    }, IN_PROGRESS_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeInProgressOrder]);

  const handleLoadingComplete = useCallback(() => {
    if (pendingResult.current) {
      setResult(pendingResult.current);
      setStage("result");
    }
  }, []);

  const handleRestart = useCallback(() => {
    setResult(null);
    setSurnameOptions(null);
    setErrorMessage(null);
    setLastPayload(null);
    setResumeToLastStep(false);
    setRequestDone(false);
    setPaidOrder(null);
    pendingResult.current = null;
    setStage("form");
  }, []);

  return (
    <main className="flex flex-1 flex-col">
      {stage === "form" && (
        <>
          <Hero />
          <FamilyInputForm
            key={resumeToLastStep ? "resumed" : "fresh"}
            onSubmit={doSubmit}
            submitting={submitting}
            surnameOptions={surnameOptions}
            errorMessage={errorMessage}
            initialValues={lastPayload}
            isLoggedIn={isLoggedIn}
            isAdmin={isAdmin}
            onLoginRequired={handleLoginRequired}
            onPaymentRequired={handlePaymentRequired}
            paidOrder={paidOrder}
            initialStep={resumeToLastStep ? FAMILY_WIZARD_LAST_STEP : undefined}
            priceByCount={priceByCount}
          />
        </>
      )}

      {stage === "loading" && (
        <LoadingStages
          isDone={requestDone}
          onComplete={handleLoadingComplete}
          longFinalStage
          stages={FAMILY_LOADING_STAGES}
          candidateCount={lastPayload?.candidateCount ?? activeInProgressOrder?.candidateCount}
        />
      )}

      {stage === "result" && result && (
        <FamilyResultsDashboard data={result} onRestart={handleRestart} searchPayload={lastPayload} />
      )}

      {showAuthModal && (
        <AuthRequiredModal
          onClose={() => setShowAuthModal(false)}
          loginHref={`/login?next=${encodeURIComponent("/family-naming?resume=1")}`}
        />
      )}

      {showPaymentModal && lastPayload && (
        <PaymentRequiredModal
          candidateCount={lastPayload.candidateCount}
          amount={priceByCount[lastPayload.candidateCount] ?? null}
          payload={lastPayload}
          descriptionText={`${lastPayload.candidateCount}개 추천 결과를 생성하려면 결제가 필요합니다. 카드·애플페이·페이코·가상계좌·휴대폰결제로 결제할 수 있습니다.`}
          checkoutEndpoint="/api/payment/family-checkout"
          onClose={() => setShowPaymentModal(false)}
          onPaid={handlePaymentPaid}
        />
      )}
    </main>
  );
}
