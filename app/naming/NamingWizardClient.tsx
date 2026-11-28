"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hero from "@/app/components/Hero";
import InputForm, { NAMING_WIZARD_LAST_STEP } from "@/app/components/InputForm";
import LoadingStages from "@/app/components/LoadingStages";
import ResultsDashboard from "@/app/components/ResultsDashboard";
import NamePreviewSelector from "@/app/components/NamePreviewSelector";
import AuthRequiredModal from "@/app/components/AuthRequiredModal";
import PaymentRequiredModal from "@/app/components/PaymentRequiredModal";
import {
  loadMoreNamePreview,
  sendNameFeedback,
  startNamePreview,
  submitNaming,
  type NameApiResult,
  type NamePreviewResult,
  type NameReportRequest,
  type NamingInputPayload,
  type NamingSelectionPayload,
} from "@/app/lib/name-client";
import type { CandidateCount } from "@/lib/naming/config";
import type { PaymentStatus } from "@/lib/payment/types";
import { computeNamingPrice, isAdminFreeNamingSelection, NAMING_SELECTION_MAX } from "@/lib/payment/config";

// Phase 23(CLAUDE.md 0.8) — form(입력) → previewLoading → select(무료 미리보기에서 이름 고르기)
// → (결제 모달) → loading(LLM 레포트 생성) → result.
type Stage = "form" | "previewLoading" | "select" | "loading" | "result";

// 로그인 베타 — 로그인 안내 모달로 이어질 때 지금까지 입력한 값을 임시 보관하는 키.
// /naming?resume=1로 돌아왔을 때 이 값을 읽어 폼을 다시 채운다(위저드 처음부터 반복 방지).
const PENDING_NAMING_KEY = "yourname_pending_naming";

// 2026.8.5 — 백그라운드 생성 복구 폴링 주기·타임아웃. LLM 해설 생성이 최대 3분 가까이 걸릴 수 있다.
const IN_PROGRESS_POLL_INTERVAL_MS = 3000;
const IN_PROGRESS_POLL_TIMEOUT_MS = 5 * 60 * 1000;

// 결제 복귀 시 웹훅이 아직 도착하지 않았으면(status='pending') 잠시 기다렸다가 자동 제출한다 —
// 그냥 선택 화면에 두면 사용자가 다시 "생성"을 눌러 두 번 결제하는 사고가 날 수 있다.
const PAYMENT_RETURN_POLL_INTERVAL_MS = 2000;
const PAYMENT_RETURN_POLL_ATTEMPTS = 15;
// 2026.11.28 — 미리보기(시작·더보기) 응답이 너무 빨라 "정말 분석한 건가" 싶다는 피드백으로, 성공 응답은
// 최소 이 시간만큼 로딩을 보여준 뒤 표시한다(순수 UX 연출 — 서버 계산과 무관). 실패·로그인 필요는 즉시 표시.
const MIN_PREVIEW_WAIT_MS = 5000;

async function withMinPreviewWait<T extends { ok: boolean }>(request: Promise<T>): Promise<T> {
  const startedAt = Date.now();
  const outcome = await request;
  const remaining = MIN_PREVIEW_WAIT_MS - (Date.now() - startedAt);
  if (outcome.ok && remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
  return outcome;
}

interface InProgressOrder {
  orderId: number;
  candidateCount: CandidateCount;
}

/** app/naming/page.tsx가 ?orderId=N으로 복원한 주문(결제 복귀 또는 생성 실패 후 재시도). */
export interface RestoredOrder {
  id: number;
  status: PaymentStatus;
  candidateCount: CandidateCount;
  /** 결제창에서 막 돌아온 경우(paymentReturn=1)면 paid 확인 즉시 자동으로 레포트를 생성한다. */
  autoSubmit: boolean;
}

interface NamingWizardClientProps {
  isLoggedIn: boolean;
  /** 서버가 isAdminUser()로 판단한 값 — 관리자 무료 테스트(3개 이하, 0.8) 표시·제출 분기에 쓴다. */
  isAdmin: boolean;
  /** 서버가 이미 판단한 "결제는 끝났지만 아직 결과가 안 나온" 진행 중 주문(2026.8.5). */
  inProgressOrder: InProgressOrder | null;
  /** 서버가 복원한 미리보기(?preview= 또는 ?orderId=). 있으면 선택 화면부터 시작한다. */
  initialPreview: NamePreviewResult | null;
  initialSelection: string[];
  restoredOrder: RestoredOrder | null;
}

export default function NamingWizardClient({
  isLoggedIn,
  isAdmin,
  inProgressOrder,
  initialPreview,
  initialSelection,
  restoredOrder,
}: NamingWizardClientProps) {
  const [stage, setStage] = useState<Stage>(inProgressOrder ? "loading" : initialPreview ? "select" : "form");
  // 2026.8.5 — 서버 prop(초기값)과 별개로, 탭이 다시 보이는 시점마다 클라이언트가 새로 알아낸 값.
  const [activeInProgressOrder, setActiveInProgressOrder] = useState<InProgressOrder | null>(inProgressOrder);
  const [requestDone, setRequestDone] = useState(false);

  // 입력 폼 상태(로그인 후 재개·성씨 한자 재선택 시 복원용). SSR과 같은 기본값으로 시작하고
  // 복원은 마운트 후 effect에서만 한다(2026.7.30 하이드레이션 불일치 수정 참고).
  const [lastInput, setLastInput] = useState<NamingInputPayload | null>(null);
  const [resumeToLastStep, setResumeToLastStep] = useState(false);
  const [surnameOptions, setSurnameOptions] = useState<string[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // 미리보기·선택 상태
  const [preview, setPreview] = useState<NamePreviewResult | null>(initialPreview);
  const [selected, setSelected] = useState<string[]>(initialSelection);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectError, setSelectError] = useState<string | null>(null);

  const [result, setResult] = useState<NameApiResult | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authNextPath, setAuthNextPath] = useState("/naming?resume=1");
  // 결제를 마쳤지만 아직 소비되지 않은 주문. 같은 개수의 선택으로 재시도하면 재결제 없이 쓴다
  // (생성 실패 후 revertPaymentOrderToPaid로 paid로 되돌아온 경우 포함).
  const [paidOrder, setPaidOrder] = useState<{ id: number; candidateCount: number } | null>(
    restoredOrder && restoredOrder.status === "paid"
      ? { id: restoredOrder.id, candidateCount: restoredOrder.candidateCount }
      : null
  );
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const pendingResult = useRef<NameApiResult | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("resume") !== "1") return;
    const raw = sessionStorage.getItem(PENDING_NAMING_KEY);
    sessionStorage.removeItem(PENDING_NAMING_KEY);
    if (!raw) return;
    let payload: NamingInputPayload;
    try {
      payload = JSON.parse(raw) as NamingInputPayload;
    } catch {
      return; // 파싱 실패 시 복원하지 않고 빈 폼으로 진행한다.
    }
    // sessionStorage(외부 시스템)를 마운트 시 1회 동기화하는 것이라 setState가 effect 본문에 있다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLastInput(payload);
    setResumeToLastStep(true);
  }, []);

  // 이름당 정액(공개 조회, 인증 불필요). 표시용일 뿐 실제 청구액은 체크아웃 API가 다시 계산한다.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/payment/price-tiers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { namingUnitPrice?: number | null } | null) => {
        if (cancelled || typeof data?.namingUnitPrice !== "number") return;
        setUnitPrice(data.namingUnitPrice);
      })
      .catch(() => {
        // 가격 표시만 실패할 뿐 결제 자체는 서버가 다시 계산하므로 무시한다.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 미리보기 ------------------------------------------------------------------

  const handleStartPreview = useCallback(async (input: NamingInputPayload) => {
    setLastInput(input);
    setResumeToLastStep(false);
    setFormError(null);
    setStage("previewLoading");

    const outcome = await withMinPreviewWait(startNamePreview(input));
    if (!outcome.ok) {
      setStage("form");
      setResumeToLastStep(true);
      if (outcome.authRequired) {
        sessionStorage.setItem(PENDING_NAMING_KEY, JSON.stringify(input));
        setAuthNextPath("/naming?resume=1");
        setShowAuthModal(true);
        return;
      }
      setFormError(outcome.error);
      setSurnameOptions(outcome.surnameOptions ?? null);
      return;
    }

    setSurnameOptions(null);
    setPreview(outcome.data);
    setSelected([]);
    setPaidOrder(null);
    setSelectError(null);
    setStage("select");
    // 새로고침해도 같은 목록으로 돌아오도록 URL에 미리보기 id를 남긴다(서버가 ?preview=로 복원).
    window.history.replaceState(null, "", `/naming?preview=${outcome.data.previewId}`);
    window.scrollTo({ top: 0 });
  }, []);

  const handleLoginRequired = useCallback((input: NamingInputPayload) => {
    sessionStorage.setItem(PENDING_NAMING_KEY, JSON.stringify(input));
    setLastInput(input);
    setAuthNextPath("/naming?resume=1");
    setShowAuthModal(true);
  }, []);

  const handleLoadMore = useCallback(async () => {
    if (!preview) return;
    setLoadingMore(true);
    setSelectError(null);
    const outcome = await withMinPreviewWait(loadMoreNamePreview(preview.previewId));
    setLoadingMore(false);
    if (!outcome.ok) {
      if (outcome.authRequired) {
        setAuthNextPath(`/naming?preview=${preview.previewId}`);
        setShowAuthModal(true);
        return;
      }
      setSelectError(outcome.error);
      return;
    }
    setPreview(outcome.data);
  }, [preview]);

  // 이름 삭제(0.9) — 서버가 저장된 미리보기에서 빼고 피드백을 기록한 뒤에만 화면에서도 뺀다.
  const handleRemoveName = useCallback(
    async (hangul: string, reason: "meaning" | "dislike"): Promise<boolean> => {
      if (!preview) return false;
      setSelectError(null);
      const outcome = await sendNameFeedback(preview.previewId, hangul, reason);
      if (!outcome.ok) {
        if (outcome.authRequired) {
          setAuthNextPath(`/naming?preview=${preview.previewId}`);
          setShowAuthModal(true);
          return false;
        }
        setSelectError(outcome.error);
        return false;
      }
      setPreview((current) =>
        current ? { ...current, candidates: current.candidates.filter((c) => c.hangul !== hangul) } : current
      );
      setSelected((current) => current.filter((h) => h !== hangul));
      return true;
    },
    [preview]
  );

  const handleToggle = useCallback((hangul: string) => {
    setSelectError(null);
    setSelected((current) => {
      if (current.includes(hangul)) return current.filter((h) => h !== hangul);
      if (current.length >= NAMING_SELECTION_MAX) return current;
      return [...current, hangul];
    });
  }, []);

  // 레포트 생성 -----------------------------------------------------------------

  const doReport = useCallback(async (request: NameReportRequest) => {
    setSelectError(null);
    setRequestDone(false);
    setStage("loading");

    const outcome = await submitNaming(request);
    if (!outcome.ok) {
      setStage("select");
      if (outcome.authRequired) {
        setAuthNextPath(`/naming?preview=${request.previewId}`);
        setShowAuthModal(true);
        return;
      }
      // 서버가 402를 준 드문 경우(주문이 다른 이유로 무효화된 등) — 무효화된 주문을 잊고 결제 모달로.
      if (outcome.paymentRequired) {
        setPaidOrder(null);
        setShowPaymentModal(true);
        return;
      }
      setSelectError(outcome.error);
      return;
    }

    pendingResult.current = outcome.data;
    setRequestDone(true);
  }, []);

  const selectionPayload = useMemo<NamingSelectionPayload | null>(
    () => (preview ? { previewId: preview.previewId, selectedHangul: selected } : null),
    [preview, selected]
  );

  const handleSubmitSelection = useCallback(() => {
    if (!selectionPayload || selectionPayload.selectedHangul.length === 0) return;
    if (!isLoggedIn) {
      setAuthNextPath(`/naming?preview=${selectionPayload.previewId}`);
      setShowAuthModal(true);
      return;
    }
    // 관리자 무료 테스트(0.8) — 서버(app/api/name)도 같은 함수로 판단해 결제 소비를 건너뛴다.
    if (isAdminFreeNamingSelection(isAdmin, selectionPayload.selectedHangul.length)) {
      void doReport(selectionPayload);
      return;
    }
    if (paidOrder && paidOrder.candidateCount === selectionPayload.selectedHangul.length) {
      void doReport({ ...selectionPayload, orderId: paidOrder.id });
      return;
    }
    setShowPaymentModal(true);
  }, [selectionPayload, isLoggedIn, isAdmin, paidOrder, doReport]);

  const handlePaymentPaid = useCallback(
    (orderId: number) => {
      setShowPaymentModal(false);
      if (!selectionPayload) return;
      setPaidOrder({ id: orderId, candidateCount: selectionPayload.selectedHangul.length });
      void doReport({ ...selectionPayload, orderId });
    },
    [selectionPayload, doReport]
  );

  // 결제 복귀(모바일 풀리다이렉트) — 서버(page.tsx)가 주문의 pending_payload로 미리보기·선택을 이미
  // 복원해 내려준다. paid면 바로 자동 제출하고, 아직 pending(웹훅 지연)이면 잠시 폴링한다.
  const autoSubmitDone = useRef(false);
  useEffect(() => {
    if (!restoredOrder?.autoSubmit || !initialPreview || inProgressOrder || autoSubmitDone.current) return;
    if (initialSelection.length === 0) return;
    autoSubmitDone.current = true;
    const request: NameReportRequest = {
      previewId: initialPreview.previewId,
      selectedHangul: initialSelection,
      orderId: restoredOrder.id,
    };
    // 주소창에서 paymentReturn을 지워, 이후 새로고침이 자동 제출을 다시 시도하지 않게 한다.
    window.history.replaceState(null, "", `/naming?preview=${initialPreview.previewId}`);

    if (restoredOrder.status === "paid") {
      // 서버가 복원한 주문(외부 상태)에 맞춰 마운트 시 1회 레포트 생성을 시작하는 동기화라 effect
      // 본문에서 호출한다(autoSubmitDone ref로 Strict Mode 이중 호출에도 한 번만 실행된다).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void doReport(request);
      return;
    }
    if (restoredOrder.status !== "pending") return; // 취소·실패·이미 소비된 주문 — 선택 화면에 둔다.

    let cancelled = false;
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      fetch(`/api/payment/orders/${restoredOrder.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { status?: PaymentStatus } | null) => {
          if (cancelled) return;
          if (data?.status === "paid") {
            clearInterval(timer);
            setPaidOrder({ id: restoredOrder.id, candidateCount: restoredOrder.candidateCount });
            void doReport(request);
          } else if ((data?.status && data.status !== "pending") || attempts >= PAYMENT_RETURN_POLL_ATTEMPTS) {
            clearInterval(timer);
            if (data?.status === "pending") {
              setSelectError("결제 확인이 지연되고 있어요. 잠시 후 이 화면을 새로고침해 주세요.");
            }
          }
        })
        .catch(() => {
          // 네트워크 일시 오류 — 다음 폴링에서 재시도
        });
    }, PAYMENT_RETURN_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [restoredOrder, initialPreview, initialSelection, inProgressOrder, doReport]);

  // 2026.8.5 — 결제 앱에서 돌아올 때 bfcache로 탭이 복원되면 서버 컴포넌트가 다시 실행되지 않는다.
  // 탭이 다시 보이는 시점마다 직접 /api/payment/in-progress로 재확인한다.
  useEffect(() => {
    if ((stage !== "form" && stage !== "select") || activeInProgressOrder) return;

    const checkInProgress = () => {
      if (document.visibilityState === "hidden") return;
      fetch("/api/payment/in-progress")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: InProgressOrder | null) => {
          if (!data) return;
          // bfcache로 결제 모달이 열린 채 복원됐을 수 있다 — 로딩 화면 위에 겹치지 않게 닫는다.
          setShowPaymentModal(false);
          setActiveInProgressOrder(data);
          setStage("loading");
        })
        .catch(() => {
          // 네트워크 일시 오류 — 다음 이벤트에서 재시도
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

  // 진행 중 주문이 확인되면 완료될 때까지 폴링한다(서버 prop 또는 위 재확인).
  useEffect(() => {
    if (!activeInProgressOrder) return;
    const { orderId } = activeInProgressOrder;

    let cancelled = false;
    const deadline = Date.now() + IN_PROGRESS_POLL_TIMEOUT_MS;

    const timer = setInterval(() => {
      if (cancelled) return;
      if (Date.now() > deadline) {
        clearInterval(timer);
        setActiveInProgressOrder(null);
        setStage("form");
        setFormError("결과 생성이 예상보다 오래 걸리고 있어요. 마이페이지에서 완료 여부를 확인해 주세요.");
        return;
      }

      fetch(`/api/payment/orders/${orderId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { status?: string; namingResultId?: number | null } | null) => {
          if (cancelled || !data) return;

          if (data.namingResultId) {
            // 생성이 끝나 결과가 저장돼 있다 — 마이페이지 상세(기존 화면 재사용)로 이동한다.
            clearInterval(timer);
            window.location.href = `/mypage/naming/${data.namingResultId}`;
            return;
          }

          if (data.status !== "consumed") {
            // 생성 중이 아닌데 결과도 없다 — LLM 실패로 paid로 되돌아간 경우(revertPaymentOrderToPaid).
            // 서버(page.tsx)가 이 주문의 선택을 복원하도록 ?orderId=로 다시 연다(재결제 없이 재시도).
            clearInterval(timer);
            window.location.href = `/naming?orderId=${orderId}`;
          }
          // status === 'consumed' && namingResultId 없음 — 여전히 생성 중.
        })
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
      window.scrollTo({ top: 0 });
    }
  }, []);

  const handleRestart = useCallback(() => {
    setResult(null);
    setSurnameOptions(null);
    setFormError(null);
    setLastInput(null);
    setResumeToLastStep(false);
    setRequestDone(false);
    setPaidOrder(null);
    setPreview(null);
    setSelected([]);
    setSelectError(null);
    pendingResult.current = null;
    setStage("form");
    window.history.replaceState(null, "", "/naming");
  }, []);

  const paymentAmount =
    unitPrice !== null && selectionPayload ? computeNamingPrice(selectionPayload.selectedHangul.length, unitPrice) : null;

  return (
    <main className="flex flex-1 flex-col">
      {stage === "form" && (
        <>
          <Hero />
          <InputForm
            // 재개 복원이 마운트 이후(effect)에 끝나므로, 그 순간 key를 바꿔 새로 마운트시킨다
            // (useState 초기값은 최초 렌더에만 쓰인다). 하이드레이션 이후의 순수 클라이언트 갱신이라 안전하다.
            key={resumeToLastStep ? "resumed" : "fresh"}
            onSubmit={handleStartPreview}
            submitting={false}
            surnameOptions={surnameOptions}
            errorMessage={formError}
            initialValues={lastInput}
            isLoggedIn={isLoggedIn}
            onLoginRequired={handleLoginRequired}
            initialStep={resumeToLastStep ? NAMING_WIZARD_LAST_STEP : undefined}
          />
        </>
      )}

      {stage === "previewLoading" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-24 text-center">
          <div
            className="h-8 w-8 animate-spin rounded-full border-2 border-brand-400 border-t-transparent"
            aria-hidden="true"
          />
          <p className="text-body-lg font-medium text-text-primary">사주를 분석해 어울리는 이름을 찾고 있어요</p>
          <p className="text-body-sm text-text-secondary">보통 몇 초면 끝나요.</p>
        </div>
      )}

      {stage === "select" && preview && (
        <NamePreviewSelector
          preview={preview}
          unitPrice={unitPrice}
          isAdmin={isAdmin}
          selected={selected}
          onToggle={handleToggle}
          onLoadMore={handleLoadMore}
          onRemove={handleRemoveName}
          loadingMore={loadingMore}
          onSubmit={handleSubmitSelection}
          submitting={false}
          errorMessage={selectError}
          onRestart={handleRestart}
        />
      )}

      {stage === "loading" && (
        <LoadingStages
          isDone={requestDone}
          onComplete={handleLoadingComplete}
          longFinalStage
          candidateCount={selected.length || activeInProgressOrder?.candidateCount}
        />
      )}

      {stage === "result" && result && (
        <ResultsDashboard data={result} onRestart={handleRestart} searchPayload={lastInput} />
      )}

      {showAuthModal && (
        <AuthRequiredModal
          onClose={() => setShowAuthModal(false)}
          loginHref={`/login?next=${encodeURIComponent(authNextPath)}`}
        />
      )}

      {showPaymentModal && selectionPayload && selectionPayload.selectedHangul.length > 0 && (
        <PaymentRequiredModal
          candidateCount={selectionPayload.selectedHangul.length as CandidateCount}
          amount={paymentAmount}
          payload={selectionPayload}
          namingSelection={selectionPayload}
          descriptionText={`선택한 이름 ${selectionPayload.selectedHangul.length}개(${selectionPayload.selectedHangul.join(", ")})의 작명 레포트를 생성하려면 결제가 필요합니다${
            unitPrice !== null ? ` (이름당 ${unitPrice.toLocaleString("ko-KR")}원)` : ""
          }. 카드·애플페이·페이코·가상계좌·휴대폰결제로 결제할 수 있습니다.`}
          onClose={() => setShowPaymentModal(false)}
          onPaid={handlePaymentPaid}
        />
      )}
    </main>
  );
}
