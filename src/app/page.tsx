import { AuthGate } from "@/components/auth-gate";
import { CollectButton } from "@/components/collect-button";
import { NewsBoard } from "@/components/news-board";
import { getDashboardData } from "@/lib/dashboard";

// "뉴스 가져오기" 서버 액션의 실행 시간 제한(초)
export const maxDuration = 60;

export default function Home() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}

async function Dashboard() {
  const { categories, articles, lastCollectedLabel } = await getDashboardData();

  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">대시보드</h1>
          <p className="text-slate-600">수집한 AI 뉴스를 카테고리별로 확인하세요.</p>
        </div>
        <div className="flex flex-wrap items-start justify-end gap-3">
          {lastCollectedLabel && (
            <p className="text-[13px] leading-[44px] text-slate-500">
              마지막 수집: {lastCollectedLabel}
            </p>
          )}
          <CollectButton />
        </div>
      </div>
      <NewsBoard categories={categories} articles={articles} />
    </main>
  );
}
