import { SignOutButton } from "@clerk/nextjs";
import { Suspense, type ReactNode } from "react";
import { LoginScreen } from "@/components/login-screen";
import { getAccess } from "@/lib/auth";

/** 모든 페이지의 내용은 이 게이트 안에 둔다. 허용된 계정에게만 children을 렌더링한다. */
export function AuthGate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="m-auto p-8">확인 중…</p>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: ReactNode }) {
  const access = await getAccess();

  if (access === "signed-out") return <LoginScreen />;

  if (access === "forbidden") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
        <p>접근 권한이 없습니다.</p>
        <LogoutButton />
      </main>
    );
  }

  return (
    <>
      <header className="border-b border-slate-200 bg-white py-4">
        <div className="mx-auto flex w-full max-w-[1120px] items-center justify-between px-6">
          <span className="font-bold text-blue-600">AI 뉴스 수집기</span>
          <LogoutButton />
        </div>
      </header>
      {children}
    </>
  );
}

function LogoutButton() {
  return (
    <SignOutButton redirectUrl="/">
      <button
        type="button"
        className="rounded-full border border-foreground/20 px-4 py-2 text-sm"
      >
        로그아웃
      </button>
    </SignOutButton>
  );
}
