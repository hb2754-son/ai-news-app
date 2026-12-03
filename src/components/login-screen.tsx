"use client";

import { useAuth, useClerk } from "@clerk/nextjs";
import { useCallback, useEffect } from "react";

export function LoginScreen() {
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();

  const openLogin = useCallback(() => {
    clerk.openSignIn({
      withSignUp: false,
      forceRedirectUrl: "/",
      appearance: { elements: { footerAction: { display: "none" } } },
    });
  }, [clerk]);

  // 접속하면 로그인 모달을 바로 연다.
  useEffect(() => {
    if (isLoaded && !isSignedIn) openLogin();
  }, [isLoaded, isSignedIn, openLogin]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-2xl font-semibold">AI 뉴스 수집기</h1>
      <button
        type="button"
        onClick={openLogin}
        disabled={!isLoaded}
        className="rounded-full bg-foreground px-6 py-3 text-background disabled:opacity-50"
      >
        로그인
      </button>
    </main>
  );
}
