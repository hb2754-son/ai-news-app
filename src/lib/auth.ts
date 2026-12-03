import "server-only";
import { currentUser } from "@clerk/nextjs/server";

export type Access = "signed-out" | "forbidden" | "allowed";

export async function getAccess(): Promise<Access> {
  const user = await currentUser();
  if (!user) return "signed-out";

  // ALLOWED_EMAIL이 비어 있으면 아무도 통과시키지 않는다.
  const allowed = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  const email = user.primaryEmailAddress;
  const ok =
    !!allowed &&
    email?.verification?.status === "verified" &&
    email.emailAddress.toLowerCase() === allowed;

  return ok ? "allowed" : "forbidden";
}

/** 모든 서버 액션·라우트 핸들러는 실행 전에 이 함수를 호출한다. */
export async function requireAllowedUser(): Promise<void> {
  if ((await getAccess()) !== "allowed") {
    throw new Error("접근 권한이 없습니다.");
  }
}
