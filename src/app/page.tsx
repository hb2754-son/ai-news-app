import { AuthGate } from "@/components/auth-gate";

export default function Home() {
  return (
    <AuthGate>
      <main className="flex-1 p-6">
        <p>아직 수집한 뉴스가 없습니다.</p>
      </main>
    </AuthGate>
  );
}
