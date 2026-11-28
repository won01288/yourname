"use client";

import type { ReactNode } from "react";

interface ConfirmSubmitButtonProps {
  message: string;
  className?: string;
  children: ReactNode;
}

// Server Action 폼의 제출 버튼 — 되돌리기 어려운 작업이라 confirm()으로 한 번 더 확인한다
// (AdminInquiryPanel의 삭제 확인과 같은 방식). 취소하면 제출을 막는다.
export default function ConfirmSubmitButton({ message, className, children }: ConfirmSubmitButtonProps) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
