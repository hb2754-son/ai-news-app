import { clerkMiddleware } from "@clerk/nextjs/server";

// 세션만 연결한다. 접근 제어는 데이터에 가까운 곳(src/lib/auth.ts)에서 한다.
export default clerkMiddleware();

export const config = {
  matcher: [
    // Next 내부 파일과 정적 파일은 제외
    "/((?!_next|[^?]*\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
